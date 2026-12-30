import crypto from 'node:crypto';
import { ReconciliationBatch } from '../../models/reconciliationBatch.model.js';
import { ReconciliationRecord } from '../../models/reconciliationRecord.model.js';
import { Payment } from '../../models/payment.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import {
  RECONCILIATION_SOURCE,
  RECONCILIATION_BATCH_STATUS,
  RECONCILIATION_RECORD_STATUS,
  RECONCILIATION_MATCH_RULE,
  RECONCILIATION_RESOLUTION_TYPE,
  DEFAULT_DATE_TOLERANCE_DAYS,
} from '../../constants/reconciliation.js';
import { PAYMENT_STATUS, PAYMENT_TYPE, EXTERNAL_PAYMENT_RAILS } from '../../constants/payments.js';
import * as ledgerAdminService from '../admin/ledgerAdmin.service.js';

/**
 * Reconciliation (Module M11): matches an imported provider/bank statement
 * against Beelapay's own internal record of external-rail payments
 * (Payment.providerRef), and separately exposes the pre-existing internal
 * ledger reconciliation (recomputed-vs-cached wallet balance, M05) that
 * this module's "Internal ledger reconciliation" requirement reuses rather
 * than re-implements.
 */

// ---------------------------------------------------------------------------
// CSV import
// ---------------------------------------------------------------------------

/** A tiny, dependency-free CSV parser — adequate for the small, well-formed statement exports this MVP ingests. Expects a header row naming at least reference,amount,currency,date (description optional). Handles double-quoted fields containing commas. */
export function parseCsv(csvContent) {
  const lines = String(csvContent)
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (lines.length < 2) throw ApiError.badRequest('Statement must have a header row and at least one data row');

  function splitLine(line) {
    const fields = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    fields.push(current);
    return fields.map((f) => f.trim());
  }

  const header = splitLine(lines[0]).map((h) => h.toLowerCase());
  const required = ['reference', 'amount', 'currency', 'date'];
  for (const col of required) {
    if (!header.includes(col)) throw ApiError.badRequest(`Statement is missing required column "${col}"`);
  }

  return lines.slice(1).map((line) => {
    const fields = splitLine(line);
    const row = {};
    header.forEach((col, idx) => {
      row[col] = fields[idx] ?? '';
    });
    return row;
  });
}

function toMinorUnitsFromDecimalString(amountStr) {
  // Statement amounts arrive as decimal major-unit strings (e.g. "1250.00");
  // every rail Beelapay supports here uses 2 decimal places.
  const cleaned = String(amountStr).replace(/[, ]/g, '');
  const normalized = Number(cleaned);
  if (!Number.isFinite(normalized)) throw ApiError.badRequest(`Invalid amount "${amountStr}" on a statement row`);
  return BigInt(Math.round(normalized * 100)).toString();
}

export async function importStatement({ source, providerName, fileName, csvContent }, ctx) {
  if (!Object.values(RECONCILIATION_SOURCE).includes(source)) throw ApiError.badRequest(`Unknown reconciliation source "${source}"`);
  if (!providerName || !providerName.trim()) throw ApiError.badRequest('providerName is required');

  const checksum = crypto.createHash('sha256').update(String(csvContent)).digest('hex');

  const existingBatches = await ReconciliationBatch.find({ source, providerName, checksum });
  const duplicateBatch = existingBatches.find((b) => b.status === RECONCILIATION_BATCH_STATUS.COMPLETED);
  if (duplicateBatch) {
    throw ApiError.conflict(`This exact statement was already imported as batch ${duplicateBatch.id} on ${duplicateBatch.createdAt}`);
  }

  const batch = await ReconciliationBatch.create({
    source,
    providerName,
    fileName,
    checksum,
    importedByUserId: ctx.actor.sub,
    correlationId: ctx.correlationId,
    status: RECONCILIATION_BATCH_STATUS.PROCESSING,
  });

  let rows;
  try {
    rows = parseCsv(csvContent);
  } catch (err) {
    batch.status = RECONCILIATION_BATCH_STATUS.FAILED;
    batch.errorMessage = err.message;
    await batch.save();
    throw err;
  }

  let matchedCount = 0;
  let unmatchedCount = 0;
  let exceptionCount = 0;
  let duplicateCount = 0;

  for (const row of rows) {
    const amountMinor = toMinorUnitsFromDecimalString(row.amount);
    const currency = String(row.currency).toUpperCase();
    const valueDate = new Date(row.date);
    if (Number.isNaN(valueDate.getTime())) throw ApiError.badRequest(`Invalid date "${row.date}" on a statement row`);

    // Per-row duplicate detection: the same provider having already sent us
    // this exact reference+amount in an earlier batch (brief: "Duplicate
    // statement detection" extends to individual rows, not just whole-file
    // re-uploads — a provider's export can overlap a prior day's file).
    const priorRows = await ReconciliationRecord.find({ providerName, externalReference: row.reference, amountMinor });
    const isDuplicateRow = priorRows.some((r) => String(r.batchId) !== String(batch.id));

    const record = await ReconciliationRecord.create({
      batchId: batch.id,
      source,
      providerName,
      externalReference: row.reference,
      amountMinor,
      currency,
      valueDate,
      description: row.description || null,
      rawRow: row,
      status: isDuplicateRow ? RECONCILIATION_RECORD_STATUS.DUPLICATE : RECONCILIATION_RECORD_STATUS.UNMATCHED,
      investigationNotes: [],
      resolution: null,
    });

    if (isDuplicateRow) {
      duplicateCount += 1;
      continue;
    }

    const outcome = await matchRecord(record);
    if (outcome.status === RECONCILIATION_RECORD_STATUS.MATCHED) matchedCount += 1;
    else if (outcome.status === RECONCILIATION_RECORD_STATUS.EXCEPTION) exceptionCount += 1;
    else unmatchedCount += 1;
  }

  batch.status = RECONCILIATION_BATCH_STATUS.COMPLETED;
  batch.rowCount = rows.length;
  batch.matchedCount = matchedCount;
  batch.unmatchedCount = unmatchedCount;
  batch.exceptionCount = exceptionCount;
  batch.duplicateCount = duplicateCount;
  await batch.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'reconciliation.batch.imported',
    entityType: 'ReconciliationBatch',
    entityId: batch.id,
    correlationId: ctx.correlationId,
    after: { source, providerName, fileName, rowCount: rows.length, matchedCount, unmatchedCount, exceptionCount, duplicateCount },
    ipAddress: ctx.ipAddress,
  });

  return serializeBatch(batch);
}

// ---------------------------------------------------------------------------
// Matching engine
// ---------------------------------------------------------------------------

/** What the provider's own statement shows: a payout is sent net of Beelapay's fee, which never leaves Beelapay. */
function amountOnRail(payment) {
  if (payment.type !== PAYMENT_TYPE.EXTERNAL_PAYOUT) return payment.amountMinor;
  return (BigInt(payment.amountMinor) - BigInt(payment.feeMinor || '0')).toString();
}

/**
 * Tries, in priority order: (1) exact provider-reference match, re-checking
 * amount+currency on that same candidate so a reference collision never
 * silently papers over a real discrepancy; (2) amount+currency+date-
 * tolerance, when no reference match exists (a provider's own reference
 * format sometimes differs from what Beelapay stored, especially early in
 * an integration). Anything else is left unmatched for manual
 * investigation — this engine never guesses between multiple equally
 * plausible candidates.
 */
export async function matchRecord(record, { dateToleranceDays = DEFAULT_DATE_TOLERANCE_DAYS } = {}) {
  const alreadyMatchedPaymentIds = new Set(
    (await ReconciliationRecord.find({ status: RECONCILIATION_RECORD_STATUS.MATCHED })).map((r) => String(r.matchedPaymentId)),
  );

  const candidatesByReference = (await Payment.find({ providerRef: record.externalReference })).filter(
    (p) => EXTERNAL_PAYMENT_RAILS.includes(p.rail) && !alreadyMatchedPaymentIds.has(String(p.id)),
  );

  if (candidatesByReference.length === 1) {
    const payment = candidatesByReference[0];
    const railAmountMinor = amountOnRail(payment);
    const amountOk = railAmountMinor === record.amountMinor;
    const currencyOk = payment.currency === record.currency;
    if (amountOk && currencyOk) {
      return applyMatch(record, payment, RECONCILIATION_MATCH_RULE.EXACT_REFERENCE, 1.0);
    }
    return applyException(
      record,
      `Reference "${record.externalReference}" matched payment ${payment.id}, but ${!amountOk ? `amount differs (statement ${record.amountMinor} vs ledger ${railAmountMinor})` : ''}${!amountOk && !currencyOk ? ' and ' : ''}${!currencyOk ? `currency differs (statement ${record.currency} vs ledger ${payment.currency})` : ''}`,
    );
  }
  if (candidatesByReference.length > 1) {
    return applyException(record, `Reference "${record.externalReference}" matches ${candidatesByReference.length} internal payments — ambiguous, needs manual match`);
  }

  // No reference match: fall back to amount + currency + date tolerance.
  const toleranceMs = dateToleranceDays * 86400000;
  const allExternalSettled = await Payment.find({ status: PAYMENT_STATUS.SETTLED, currency: record.currency });
  const candidatesByAmount = allExternalSettled.filter((p) => {
    if (amountOnRail(p) !== record.amountMinor) return false;
    if (!EXTERNAL_PAYMENT_RAILS.includes(p.rail)) return false;
    if (alreadyMatchedPaymentIds.has(String(p.id))) return false;
    const diff = Math.abs(new Date(p.updatedAt).getTime() - record.valueDate.getTime());
    return diff <= toleranceMs;
  });

  if (candidatesByAmount.length === 1) {
    return applyMatch(record, candidatesByAmount[0], RECONCILIATION_MATCH_RULE.AMOUNT_CURRENCY_DATE_TOLERANCE, 0.7);
  }
  if (candidatesByAmount.length > 1) {
    return applyException(record, `${candidatesByAmount.length} internal payments match on amount/currency within ${dateToleranceDays} day(s) — ambiguous, needs manual match`);
  }

  record.status = RECONCILIATION_RECORD_STATUS.UNMATCHED;
  await record.save();
  return record;
}

async function applyMatch(record, payment, rule, confidence) {
  record.status = RECONCILIATION_RECORD_STATUS.MATCHED;
  record.matchedPaymentId = payment.id;
  record.matchRuleApplied = rule;
  record.matchConfidence = confidence;
  record.matchNote = null;
  await record.save();
  return record;
}

async function applyException(record, note) {
  record.status = RECONCILIATION_RECORD_STATUS.EXCEPTION;
  record.matchNote = note;
  await record.save();
  return record;
}

// ---------------------------------------------------------------------------
// Queues, investigation, resolution, reports
// ---------------------------------------------------------------------------

export function serializeBatch(batch) {
  return {
    id: batch.id,
    source: batch.source,
    providerName: batch.providerName,
    fileName: batch.fileName,
    status: batch.status,
    errorMessage: batch.errorMessage,
    rowCount: batch.rowCount,
    matchedCount: batch.matchedCount,
    unmatchedCount: batch.unmatchedCount,
    exceptionCount: batch.exceptionCount,
    duplicateCount: batch.duplicateCount,
    importedByUserId: String(batch.importedByUserId),
    createdAt: batch.createdAt,
  };
}

export function serializeRecord(record) {
  return {
    id: record.id,
    batchId: String(record.batchId),
    source: record.source,
    providerName: record.providerName,
    externalReference: record.externalReference,
    amountMinor: record.amountMinor,
    currency: record.currency,
    valueDate: record.valueDate,
    description: record.description,
    status: record.status,
    matchedPaymentId: record.matchedPaymentId ? String(record.matchedPaymentId) : null,
    matchRuleApplied: record.matchRuleApplied,
    matchConfidence: record.matchConfidence,
    matchNote: record.matchNote,
    investigationNotes: record.investigationNotes,
    resolution: record.resolution,
    createdAt: record.createdAt,
  };
}

export async function listBatches({ source, providerName } = {}) {
  const filter = {};
  if (source) filter.source = source;
  if (providerName) filter.providerName = providerName;
  const batches = await ReconciliationBatch.find(filter);
  return batches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(serializeBatch);
}

export async function getBatch(batchId) {
  const batch = await ReconciliationBatch.findById(batchId);
  if (!batch) throw ApiError.notFound('Reconciliation batch not found');
  return serializeBatch(batch);
}

/** The "unmatched transaction queue" (and, with a status filter, the exception queue too). */
export async function listRecords({ batchId, status, providerName } = {}) {
  const filter = {};
  if (batchId) filter.batchId = batchId;
  if (status) filter.status = status;
  if (providerName) filter.providerName = providerName;
  const records = await ReconciliationRecord.find(filter);
  return records.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(serializeRecord);
}

export async function getRecord(recordId) {
  const record = await ReconciliationRecord.findById(recordId);
  if (!record) throw ApiError.notFound('Reconciliation record not found');
  return serializeRecord(record);
}

export async function addInvestigationNote(recordId, { note }, ctx) {
  const record = await ReconciliationRecord.findById(recordId);
  if (!record) throw ApiError.notFound('Reconciliation record not found');
  if (!note || !note.trim()) throw ApiError.badRequest('note is required');

  record.investigationNotes = [...record.investigationNotes, { byUserId: ctx.actor.sub, note, createdAt: new Date() }];
  await record.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'reconciliation.record.note_added',
    entityType: 'ReconciliationRecord',
    entityId: record.id,
    correlationId: ctx.correlationId,
    after: { note },
    ipAddress: ctx.ipAddress,
  });
  return serializeRecord(record);
}

/**
 * Closes out an exception/unmatched record (brief: "Exception
 * investigation" + "Resolution history"). `manual_match` additionally
 * links the record to a specific Payment chosen by the investigator (and
 * moves its status to `matched`, not `resolved` — a manual match is still
 * a match); every other resolution type moves it to `resolved` with no
 * match.
 */
export async function resolveRecord(recordId, { resolutionType, note, paymentId }, ctx) {
  const record = await ReconciliationRecord.findById(recordId);
  if (!record) throw ApiError.notFound('Reconciliation record not found');
  if (![RECONCILIATION_RECORD_STATUS.UNMATCHED, RECONCILIATION_RECORD_STATUS.EXCEPTION, RECONCILIATION_RECORD_STATUS.DUPLICATE].includes(record.status)) {
    throw ApiError.conflict(`Record is already "${record.status}"`);
  }
  if (!Object.values(RECONCILIATION_RESOLUTION_TYPE).includes(resolutionType)) {
    throw ApiError.badRequest(`Unknown resolutionType "${resolutionType}"`);
  }

  if (resolutionType === RECONCILIATION_RESOLUTION_TYPE.MANUAL_MATCH) {
    if (!paymentId) throw ApiError.badRequest('paymentId is required for a manual_match resolution');
    const payment = await Payment.findById(paymentId);
    if (!payment) throw ApiError.notFound('Payment not found');
    record.status = RECONCILIATION_RECORD_STATUS.MATCHED;
    record.matchedPaymentId = payment.id;
    record.matchRuleApplied = RECONCILIATION_MATCH_RULE.MANUAL;
    record.matchConfidence = 1.0;
  } else {
    record.status = RECONCILIATION_RECORD_STATUS.RESOLVED;
  }

  record.resolution = { resolutionType, note: note || null, resolvedByUserId: ctx.actor.sub, resolvedAt: new Date() };
  await record.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'reconciliation.record.resolved',
    entityType: 'ReconciliationRecord',
    entityId: record.id,
    correlationId: ctx.correlationId,
    after: { resolutionType, note, status: record.status },
    ipAddress: ctx.ipAddress,
  });
  return serializeRecord(record);
}

/** Reconciliation reports (brief) — per-provider/per-status summary over a date range, computed over ReconciliationRecord. */
export async function getReconciliationReport({ providerName, from, to } = {}) {
  const filter = {};
  if (providerName) filter.providerName = providerName;
  const records = await ReconciliationRecord.find(filter);
  const fromMs = from ? new Date(from).getTime() : -Infinity;
  const toMs = to ? new Date(to).getTime() : Infinity;

  const byProvider = new Map();
  for (const r of records) {
    const ts = new Date(r.createdAt).getTime();
    if (ts < fromMs || ts > toMs) continue;
    const bucket = byProvider.get(r.providerName) || {
      providerName: r.providerName,
      matched: 0,
      unmatched: 0,
      exception: 0,
      duplicate: 0,
      resolved: 0,
      totalAmountMinorByCurrency: {},
    };
    bucket[r.status] = (bucket[r.status] || 0) + 1;
    bucket.totalAmountMinorByCurrency[r.currency] = (BigInt(bucket.totalAmountMinorByCurrency[r.currency] || '0') + BigInt(r.amountMinor)).toString();
    byProvider.set(r.providerName, bucket);
  }

  return [...byProvider.values()];
}

/**
 * "Internal ledger reconciliation": reuses the pre-existing per-wallet
 * recomputed-vs-cached-balance check (M05's `reconcileAccount`, exposed
 * admin-side since M05 as `GET /admin/ledger/wallets/:id/reconcile`) across
 * every wallet at once, rather than re-implementing ledger-balance
 * verification a second way. Only mismatches are returned — an empty array
 * means every wallet's ledger is internally consistent.
 */
export async function internalLedgerReconciliationSummary() {
  const wallets = await Wallet.find({});
  const mismatches = [];
  for (const wallet of wallets) {
    const report = await ledgerAdminService.reconcileWallet(wallet.id);
    // `matches === null` means there is no cached balance to compare against yet (not an error); only an explicit `false` is a real discrepancy.
    if (report.matches === false) mismatches.push({ walletId: wallet.id, currency: wallet.currency, ...report });
  }
  return { walletsChecked: wallets.length, mismatchCount: mismatches.length, mismatches };
}

export default {
  parseCsv,
  importStatement,
  matchRecord,
  listBatches,
  getBatch,
  listRecords,
  getRecord,
  addInvestigationNote,
  resolveRecord,
  getReconciliationReport,
  internalLedgerReconciliationSummary,
  serializeBatch,
  serializeRecord,
};
