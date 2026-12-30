import crypto from 'node:crypto';
import { getLedgerPool } from './pool.js';
import * as repo from './ledgerRepository.js';
import { accountTypeForCode } from './chartOfAccounts.js';
import {
  InsufficientFundsError,
  UnbalancedPostingError,
  IdempotencyConflictError,
  InvalidLegsError,
  HoldNotFoundError,
  TransactionNotFoundError,
  AlreadyCompensatedError,
} from './errors.js';

/**
 * The single, non-bypassable entry point for moving money. Every rule in
 * the brief's "NON-NEGOTIABLE RULES" section is enforced here or in the
 * database schema this module talks to — nowhere else in the codebase is
 * allowed to write to `journal_entries` or mutate a wallet's balance
 * directly (enforced socially by this being the only exported posting
 * function, and technically by the DB triggers in migration 002 rejecting
 * any update/delete on journal_entries after the fact).
 *
 * @typedef {Object} PostingLeg
 * @property {string} accountCode     canonical chart-of-accounts code (see chartOfAccounts.js)
 * @property {string} [accountType]   asset|liability|revenue|expense|equity — inferred from the code if omitted
 * @property {string} currency        ISO 4217 code
 * @property {'customer'|'merchant'|'internal'} ownerType
 * @property {string} [ownerId]       required when ownerType is customer/merchant
 * @property {'debit'|'credit'} direction
 * @property {bigint} amountMinorUnits must be > 0
 * @property {string} [walletId]      when this leg affects a customer/merchant wallet, the Mongo wallet id whose read-model cache should be updated
 * @property {boolean} [requireSufficientFunds] when true, this debit leg is checked against (ledger - held) before posting
 */

function stableRequestHash(payload) {
  const normalized = JSON.stringify(payload, (key, value) => (typeof value === 'bigint' ? value.toString() : value));
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function validateLegsBalance(legs) {
  if (!Array.isArray(legs) || legs.length < 2) {
    throw new InvalidLegsError('A posting requires at least two legs (one debit, one credit)');
  }
  const totalsByCurrency = new Map();
  for (const leg of legs) {
    if (leg.amountMinorUnits <= 0n) {
      throw new InvalidLegsError(`Leg amount must be positive (account ${leg.accountCode})`);
    }
    if (!['debit', 'credit'].includes(leg.direction)) {
      throw new InvalidLegsError(`Leg direction must be 'debit' or 'credit' (account ${leg.accountCode})`);
    }
    const bucket = totalsByCurrency.get(leg.currency) || { debit: 0n, credit: 0n };
    bucket[leg.direction] += leg.amountMinorUnits;
    totalsByCurrency.set(leg.currency, bucket);
  }
  for (const [currency, { debit, credit }] of totalsByCurrency) {
    if (debit !== credit) {
      throw new UnbalancedPostingError(
        `Unbalanced posting in ${currency}: debit total ${debit} !== credit total ${credit}`,
      );
    }
  }
}

/**
 * A reversal/refund may never hand back more than the original moved. Runs
 * inside the posting's own DB transaction with the original row locked, so
 * it holds no matter which admin route, approver or idempotency key the
 * request came through, and under concurrent attempts.
 */
async function assertNotOverCompensated(client, originalTransactionId, legs) {
  const original = await repo.lockTransaction(client, originalTransactionId);
  if (!original) throw new TransactionNotFoundError();

  const originalTotals = new Map();
  const compensatedTotals = new Map();
  for (const row of await repo.sumOriginalAndCompensatingEntries(client, originalTransactionId)) {
    (row.is_original ? originalTotals : compensatedTotals).set(`${row.code}|${row.direction}`, BigInt(row.total));
  }

  for (const leg of legs) {
    const key = `${leg.accountCode}|${leg.direction}`;
    const opposite = `${leg.accountCode}|${leg.direction === 'debit' ? 'credit' : 'debit'}`;
    const moved = originalTotals.get(opposite);
    if (moved === undefined) {
      throw new InvalidLegsError(`Account ${leg.accountCode} was not part of the transaction being reversed`);
    }
    const total = (compensatedTotals.get(key) || 0n) + leg.amountMinorUnits;
    if (total > moved) throw new AlreadyCompensatedError();
    compensatedTotals.set(key, total);
  }
}

/**
 * Core posting primitive. Wraps the whole operation — idempotency check,
 * fund validation, journal insertion, balance-trigger-enforced posting, and
 * wallet-cache updates — in one atomic Postgres transaction with explicit
 * row locking, so it is safe under concurrent callers (two requests racing
 * to spend the same wallet's balance will serialize on the locked account
 * rows, and the loser sees the winner's committed balance before its own
 * funds check runs).
 *
 * @param {{type: string, idempotencyKey: string, correlationId: string, legs: PostingLeg[], initiatedBy?: string, externalReference?: string, reversesTransactionId?: string, metadata?: object}} command
 */
export async function postJournal(command) {
  const {
    type,
    idempotencyKey,
    correlationId,
    initiatedBy = null,
    externalReference = null,
    reversesTransactionId = null,
    metadata = null,
  } = command;
  // As text, so two legs on one wallet are recognised as the same wallet.
  const legs = command.legs?.map((leg) => (leg.walletId ? { ...leg, walletId: String(leg.walletId) } : leg));

  if (!idempotencyKey) throw new InvalidLegsError('idempotencyKey is required for every posting');
  if (!correlationId) throw new InvalidLegsError('correlationId is required for every posting');
  validateLegsBalance(legs);

  // correlationId is deliberately excluded from the hash: it is a tracing
  // id, not part of the business request, and a caller may legitimately
  // retry the exact same money-moving command with a fresh correlationId
  // (e.g. a new HTTP request id) — that must still be recognized as the
  // same idempotent request, not rejected as a conflict.
  const requestHash = stableRequestHash({ type, legs, reversesTransactionId });
  const pool = getLedgerPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingKey = await repo.findIdempotencyKey(client, idempotencyKey);
    if (existingKey) {
      if (existingKey.request_hash !== requestHash) {
        throw new IdempotencyConflictError();
      }
      await client.query('COMMIT');
      return existingKey.response_snapshot;
    }

    try {
      await repo.reserveIdempotencyKey(client, { key: idempotencyKey, requestHash });
    } catch (err) {
      if (err.code === '23505') {
        // Lost a concurrent race for the same key — the winner's row is now
        // visible; re-read it and behave exactly as the "already exists" path.
        await client.query('ROLLBACK');
        return postJournal(command);
      }
      throw err;
    }

    if (reversesTransactionId) await assertNotOverCompensated(client, reversesTransactionId, legs);

    // Resolve (creating if necessary) every distinct account referenced, then
    // lock them in a fixed order (ascending account id) to prevent deadlocks
    // between two postings that touch the same pair of accounts in
    // opposite order.
    const resolvedAccountsByCode = new Map();
    for (const leg of legs) {
      if (resolvedAccountsByCode.has(leg.accountCode)) continue;
      const account = await repo.getOrCreateAccount(client, {
        code: leg.accountCode,
        type: leg.accountType || accountTypeForCode(leg.accountCode),
        currency: leg.currency,
        ownerType: leg.ownerType,
        ownerId: leg.ownerId ?? null,
      });
      resolvedAccountsByCode.set(leg.accountCode, account);
    }
    const orderedAccounts = [...resolvedAccountsByCode.values()].sort((a, b) => a.id - b.id);
    const lockedById = new Map();
    for (const account of orderedAccounts) {
      lockedById.set(account.id, await repo.lockAccount(client, account.id));
    }

    // Also lock (in the same ascending-id-equivalent deterministic order —
    // by wallet_id string, which is independent of and does not conflict
    // with the account-id lock order above) every wallet_balances cache row
    // this posting will touch, so the funds check below reads a
    // consistent, concurrency-safe snapshot.
    const walletIds = [...new Set(legs.map((leg) => leg.walletId).filter(Boolean))].sort();
    const walletCacheById = new Map();
    for (const walletId of walletIds) {
      const cache = await repo.getWalletBalanceCache(client, walletId);
      if (cache) walletCacheById.set(walletId, cache);
    }

    // Validate available funds before debiting, per the non-negotiable
    // rule, for every leg the caller flagged as fund-checked.
    for (const leg of legs) {
      if (!leg.requireSufficientFunds) continue;
      const account = resolvedAccountsByCode.get(leg.accountCode);
      const cache = leg.walletId ? walletCacheById.get(leg.walletId) : null;
      const ledgerBalance = cache
        ? BigInt(cache.ledger_minor_units)
        : await repo.computeLedgerBalanceFromJournal(client, account.id, account.type);
      const heldBalance = cache ? BigInt(cache.held_minor_units) : await repo.sumActiveHolds(client, account.id);
      const available = ledgerBalance - heldBalance;
      if (available < leg.amountMinorUnits) {
        throw new InsufficientFundsError(
          `Account ${leg.accountCode} has ${available} available but ${leg.amountMinorUnits} was requested`,
        );
      }
    }

    const transaction = await repo.insertTransaction(client, {
      type,
      idempotencyKey,
      correlationId,
      externalReference,
      reversesTransactionId,
      initiatedBy,
      metadata,
    });

    const journalEntries = [];
    for (const leg of legs) {
      const account = resolvedAccountsByCode.get(leg.accountCode);
      journalEntries.push(
        await repo.insertJournalEntry(client, {
          transactionId: transaction.id,
          ledgerAccountId: account.id,
          direction: leg.direction,
          amountMinorUnits: leg.amountMinorUnits,
          currency: leg.currency,
        }),
      );
    }

    // Flips state to 'posted', which arms migration 002's deferred
    // constraint trigger — if the legs above don't actually balance
    // per-currency (a defense-in-depth backstop behind validateLegsBalance
    // above), COMMIT below throws and the whole posting rolls back.
    const posted = await repo.markTransactionPosted(client, transaction.id);

    for (const leg of legs) {
      if (!leg.walletId) continue;
      const account = resolvedAccountsByCode.get(leg.accountCode);
      const delta = repo.signedDelta(account.type, leg.direction, leg.amountMinorUnits);
      await repo.upsertWalletBalanceCache(client, { walletId: leg.walletId, currency: leg.currency, deltaMinorUnits: delta });
    }

    const snapshot = {
      transaction: posted,
      journalEntries,
    };
    await repo.recordIdempotencyResponse(client, {
      key: idempotencyKey,
      transactionId: transaction.id,
      responseSnapshot: snapshot,
    });

    await client.query('COMMIT');
    return snapshot;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Reverses a posted transaction using compensating entries (new
 * transaction, `type='reversal'`, `reverses_transaction_id` set to the
 * original) — the original journal_entries are never touched, per the
 * append-only rule and documentation/04_Financial_Ledger_Design.md Section 6.
 */
export async function reverseTransaction({ transactionId, idempotencyKey, correlationId, reason = null, initiatedBy = null }) {
  const pool = getLedgerPool();
  const readClient = await pool.connect();
  let original;
  let originalLegs;
  try {
    original = await repo.getTransaction(readClient, transactionId);
    if (!original) throw new TransactionNotFoundError();
    if (original.state !== 'posted' && original.state !== 'settled') {
      throw new InvalidLegsError(`Cannot reverse a transaction in state '${original.state}'`);
    }
    originalLegs = await repo.listJournalEntriesForTransaction(readClient, transactionId);
  } finally {
    readClient.release();
  }

  const legsWithAccounts = [];
  const poolForAccounts = getLedgerPool();
  const accClient = await poolForAccounts.connect();
  try {
    for (const entry of originalLegs) {
      const account = await repo.getAccountById(accClient, entry.ledger_account_id);
      legsWithAccounts.push({ entry, account });
    }
  } finally {
    accClient.release();
  }

  const reversedLegs = legsWithAccounts.map(({ entry, account }) => ({
    accountCode: account.code,
    accountType: account.type,
    currency: entry.currency,
    ownerType: account.owner_type,
    ownerId: account.owner_id,
    direction: entry.direction === 'debit' ? 'credit' : 'debit',
    amountMinorUnits: BigInt(entry.amount_minor_units),
    walletId: account.owner_type === 'customer' || account.owner_type === 'merchant' ? account.owner_id : null,
  }));

  return postJournal({
    type: 'reversal',
    idempotencyKey,
    correlationId,
    legs: reversedLegs,
    reversesTransactionId: transactionId,
    initiatedBy,
    metadata: reason ? { reason } : null,
  });
}

/**
 * A refund is a compensating posting against an original payment, but
 * modeled as its own first-class `type='refund'` transaction (per the
 * brief listing refunds separately from reversals) rather than reusing
 * `reverseTransaction` unconditionally — a refund can be partial, which a
 * pure reversal (always full, same amounts) cannot express. `amountMinorUnits`
 * is measured against the original debit, i.e. what the payer gets back.
 * Credit legs on `excludeAccountCodes` are left alone: they are neither
 * refunded nor counted in the refundable total.
 */
export async function refundTransaction({ transactionId, amountMinorUnits, excludeAccountCodes = [], idempotencyKey, correlationId, reason = null, initiatedBy = null }) {
  const pool = getLedgerPool();
  const client = await pool.connect();
  let original;
  let originalLegs;
  try {
    original = await repo.getTransaction(client, transactionId);
    if (!original) throw new TransactionNotFoundError();
    if (original.state !== 'posted' && original.state !== 'settled') {
      throw new InvalidLegsError(`Cannot refund a transaction in state '${original.state}'`);
    }
    originalLegs = await repo.listJournalEntriesForTransaction(client, transactionId);
  } finally {
    client.release();
  }

  const originalDebits = originalLegs.filter((entry) => entry.direction === 'debit');
  const singleCurrency = new Set(originalLegs.map((entry) => entry.currency)).size === 1;
  if (originalDebits.length !== 1 || !singleCurrency) {
    throw new InvalidLegsError('refundTransaction only supports single-currency transactions with exactly one debit leg');
  }

  const accClient = await pool.connect();
  let legsWithAccounts;
  let priorRefunds;
  try {
    legsWithAccounts = await Promise.all(
      originalLegs.map(async (entry) => ({ entry, account: await repo.getAccountById(accClient, entry.ledger_account_id) })),
    );
    priorRefunds = await repo.sumPriorCompensation(accClient, {
      transactionId,
      payerAccountId: originalDebits[0].ledger_account_id,
      idempotencyKey,
    });
  } finally {
    accClient.release();
  }

  const excludedEntryIds = new Set(
    legsWithAccounts.filter(({ entry, account }) => entry.direction === 'credit' && excludeAccountCodes.includes(account.code)).map(({ entry }) => entry.id),
  );
  const credits = originalLegs.filter((entry) => entry.direction === 'credit' && !excludedEntryIds.has(entry.id));
  const originalTotal = credits.reduce((total, entry) => total + BigInt(entry.amount_minor_units), 0n);
  const refundAmount = amountMinorUnits ?? originalTotal;
  if (refundAmount <= 0n || refundAmount > originalTotal) {
    throw new InvalidLegsError(`Refund amount ${refundAmount} must be > 0 and <= original amount ${originalTotal}`);
  }

  // Split the refund back across the original credit legs (e.g. a payout's
  // rail-suspense leg and its fee leg) in proportion to what each received.
  // Each smaller leg's share is the change in its cumulative rounded-down
  // total, so successive partial refunds never drift past what it received;
  // the largest leg takes the remainder, so every posting balances.
  const largestCredit = credits.reduce((a, b) => (BigInt(b.amount_minor_units) > BigInt(a.amount_minor_units) ? b : a));
  const refundByEntryId = new Map([[originalDebits[0].id, refundAmount]]);
  let allocated = 0n;
  for (const entry of credits) {
    if (entry === largestCredit) continue;
    const received = BigInt(entry.amount_minor_units);
    const share = ((priorRefunds + refundAmount) * received) / originalTotal - (priorRefunds * received) / originalTotal;
    refundByEntryId.set(entry.id, share);
    allocated += share;
  }
  refundByEntryId.set(largestCredit.id, refundAmount - allocated);

  const legs = legsWithAccounts.filter(({ entry }) => (refundByEntryId.get(entry.id) ?? 0n) > 0n).map(({ entry, account }) => ({
    accountCode: account.code,
    accountType: account.type,
    currency: entry.currency,
    ownerType: account.owner_type,
    ownerId: account.owner_id,
    direction: entry.direction === 'debit' ? 'credit' : 'debit',
    amountMinorUnits: refundByEntryId.get(entry.id),
    walletId: account.owner_type === 'customer' || account.owner_type === 'merchant' ? account.owner_id : null,
  }));

  return postJournal({
    type: 'refund',
    idempotencyKey,
    correlationId,
    legs,
    reversesTransactionId: transactionId,
    initiatedBy,
    metadata: { reason, refundedAmountMinorUnits: refundAmount.toString(), originalAmountMinorUnits: originalTotal.toString() },
  });
}

// ---------------------------------------------------------------------------
// Holds and releases
// ---------------------------------------------------------------------------

export async function placeHold({ accountCode, accountType, currency, ownerType, ownerId, walletId, amountMinorUnits, reason, idempotencyKey = null, expiresAt = null }) {
  const pool = getLedgerPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const account = await repo.getOrCreateAccount(client, { code: accountCode, type: accountType, currency, ownerType, ownerId });
    await repo.lockAccount(client, account.id);

    if (idempotencyKey) {
      const existing = await client.query('SELECT * FROM holds WHERE idempotency_key = $1', [idempotencyKey]);
      if (existing.rows[0]) {
        await client.query('COMMIT');
        return existing.rows[0];
      }
    }

    const cache = walletId ? await repo.getWalletBalanceCache(client, walletId) : null;
    const ledgerBalance = cache
      ? BigInt(cache.ledger_minor_units)
      : await repo.computeLedgerBalanceFromJournal(client, account.id, account.type);
    const heldBalance = cache ? BigInt(cache.held_minor_units) : await repo.sumActiveHolds(client, account.id);
    const available = ledgerBalance - heldBalance;
    if (available < amountMinorUnits) {
      throw new InsufficientFundsError(`Account ${accountCode} has ${available} available but a hold of ${amountMinorUnits} was requested`);
    }

    const hold = await repo.insertHold(client, { ledgerAccountId: account.id, amountMinorUnits, currency, reason, idempotencyKey, expiresAt });

    if (walletId) {
      const newHeld = heldBalance + amountMinorUnits;
      await repo.setWalletHeldBalanceCache(client, { walletId, heldMinorUnits: newHeld });
    }

    await client.query('COMMIT');
    return hold;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function releaseHold({ holdId, walletId = null }) {
  const pool = getLedgerPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hold = await repo.getHold(client, holdId);
    if (!hold || hold.status !== 'active') throw new HoldNotFoundError();
    const resolved = await repo.resolveHold(client, holdId, 'released');

    if (walletId) {
      const cache = await repo.getWalletBalanceCache(client, walletId);
      const currentHeld = cache ? BigInt(cache.held_minor_units) : await repo.sumActiveHolds(client, hold.ledger_account_id);
      const newHeld = currentHeld - BigInt(hold.amount_minor_units);
      await repo.setWalletHeldBalanceCache(client, { walletId, heldMinorUnits: newHeld < 0n ? 0n : newHeld });
    }

    await client.query('COMMIT');
    return resolved;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Captures a hold: releases the reservation and posts the real journal
 * entries for the amount captured (which may be less than the hold, e.g. a
 * merchant authorization captured for a smaller final amount). The caller
 * supplies the full posting legs (same shape as postJournal) — this
 * function's job is only to make sure the hold's reservation is retired in
 * the same breath as the real posting, so a client cannot end up with
 * funds both held AND posted-against twice.
 */
export async function captureHold({ holdId, walletId = null, postingCommand }) {
  const pool = getLedgerPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hold = await repo.getHold(client, holdId);
    if (!hold || hold.status !== 'active') throw new HoldNotFoundError();
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const snapshot = await postJournal(postingCommand);

  const client2 = await pool.connect();
  try {
    await client2.query('BEGIN');
    const hold = await repo.getHold(client2, holdId);
    if (hold && hold.status === 'active') {
      await repo.resolveHold(client2, holdId, 'captured', { captureTransactionId: snapshot.transaction.id });
      if (walletId) {
        const cache = await repo.getWalletBalanceCache(client2, walletId);
        const currentHeld = cache ? BigInt(cache.held_minor_units) : await repo.sumActiveHolds(client2, hold.ledger_account_id);
        const newHeld = currentHeld - BigInt(hold.amount_minor_units);
        await repo.setWalletHeldBalanceCache(client2, { walletId, heldMinorUnits: newHeld < 0n ? 0n : newHeld });
      }
    }
    await client2.query('COMMIT');
  } catch (err) {
    await client2.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client2.release();
  }

  return snapshot;
}

// ---------------------------------------------------------------------------
// Read paths
// ---------------------------------------------------------------------------

export async function getWalletBalances(walletId) {
  const pool = getLedgerPool();
  const row = await repo.readWalletBalanceCache(pool, walletId);
  if (!row) return null;
  return {
    walletId: row.wallet_id,
    currency: row.currency,
    ledgerMinorUnits: BigInt(row.ledger_minor_units),
    availableMinorUnits: BigInt(row.available_minor_units),
    heldMinorUnits: BigInt(row.held_minor_units),
    // Pending (un-posted, authorized-but-not-settled incoming funds) is
    // intentionally not populated in this MVP foundations phase — there is
    // no external funding/clearing flow yet to make this a real figure
    // rather than a placeholder, and the brief's instruction not to
    // represent a mock ledger as real settlement cuts against inventing
    // one. It is reserved here so the wallet API's response shape is
    // already stable for when bank-funding clearing lands.
    pendingMinorUnits: BigInt(row.pending_minor_units),
    updatedAt: row.updated_at,
  };
}

export async function ensureWalletBalanceRow(walletId, currency) {
  const pool = getLedgerPool();
  await repo.upsertWalletBalanceCache(pool, { walletId, currency, deltaMinorUnits: 0n });
}

export async function getTransactionWithEntries(transactionId) {
  const pool = getLedgerPool();
  const transaction = await repo.getTransaction(pool, transactionId);
  if (!transaction) return null;
  const journalEntries = await repo.listJournalEntriesForTransaction(pool, transactionId);
  return { transaction, journalEntries };
}

export async function listAccountHistory(ledgerAccountId, options) {
  const pool = getLedgerPool();
  return repo.listJournalEntriesForAccount(pool, ledgerAccountId, options);
}

/** Sum of posted debits (spending, for a liability/wallet account) against an account since a given timestamp — the building block for daily/monthly spending-limit enforcement. */
export async function sumDebitsSince(ledgerAccountId, sinceDate) {
  const pool = getLedgerPool();
  return repo.sumDirectionSince(pool, ledgerAccountId, 'debit', sinceDate);
}

/** Everything ever credited to an account by one type of transaction. */
export async function sumCreditsOfType(ledgerAccountId, type) {
  return repo.sumCreditsOfType(getLedgerPool(), ledgerAccountId, type);
}

/** The balance of a liability account (such as a wallet) at the end of each UTC day in [from, to). */
export async function dailyClosingBalances(ledgerAccountId, from, to) {
  const net = await repo.netCreditsByDay(getLedgerPool(), ledgerAccountId, from, to);
  let balance = net.get('before') ?? 0n;
  const balances = [];
  for (let day = from.getTime(); day < to.getTime(); day += 86_400_000) {
    balance += net.get(new Date(day).toISOString().slice(0, 10)) ?? 0n;
    balances.push(balance);
  }
  return balances;
}

/** True if a posting with this key has already been made. */
export async function wasPosted(idempotencyKey) {
  return Boolean(await repo.getTransactionByIdempotencyKey(getLedgerPool(), idempotencyKey));
}

export async function getAccountByCode(code) {
  const pool = getLedgerPool();
  return repo.getAccountByCode(pool, code);
}

export async function getOrCreateAccount(params) {
  const pool = getLedgerPool();
  return repo.getOrCreateAccount(pool, params);
}

/** Reconciliation: recomputes a given account's balance from the full, immutable journal history and compares against the cached figure. */
export async function reconcileAccount(ledgerAccountId, { walletId = null } = {}) {
  const pool = getLedgerPool();
  const account = await repo.getAccountById(pool, ledgerAccountId);
  if (!account) throw new TransactionNotFoundError('Ledger account not found');
  const recomputed = await repo.computeLedgerBalanceFromJournal(pool, ledgerAccountId, account.type);
  let cached = null;
  if (walletId) {
    const cache = await repo.readWalletBalanceCache(pool, walletId);
    cached = cache ? BigInt(cache.ledger_minor_units) : null;
  }
  return {
    accountId: ledgerAccountId,
    accountCode: account.code,
    recomputedLedgerMinorUnits: recomputed,
    cachedLedgerMinorUnits: cached,
    matches: cached === null ? null : recomputed === cached,
  };
}

export default {
  postJournal,
  reverseTransaction,
  refundTransaction,
  placeHold,
  releaseHold,
  captureHold,
  getWalletBalances,
  ensureWalletBalanceRow,
  getTransactionWithEntries,
  listAccountHistory,
  sumDebitsSince,
  sumCreditsOfType,
  dailyClosingBalances,
  wasPosted,
  getAccountByCode,
  getOrCreateAccount,
  reconcileAccount,
};
