import { getOrCreateAccount, reconcileAccount, getAccountByCode } from '@beelapay/financial-core';
import { merchantSettlementAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Merchant } from '../../models/merchant.model.js';
import { IdentityDocument } from '../../models/identityDocument.model.js';
import { User } from '../../models/user.model.js';
import { Payment } from '../../models/payment.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import { ACTIVE_CURRENCIES } from '../../config/countryConfig.js';
import { ROLES } from '../../constants/roles.js';
import {
  MERCHANT_KYB_STATUS,
  MERCHANT_KYB_TRANSITIONS,
  MERCHANT_STATUS,
  MERCHANT_STATUS_TRANSITIONS,
  MERCHANT_KYB_DOCUMENT_TYPES,
} from '../../constants/merchants.js';
import { PAYMENT_TYPE, PAYMENT_STATUS } from '../../constants/payments.js';

/**
 * Merchant registration, business profile, KYB and approval workflow
 * (Module M08). A merchant never gets a Mongoose `Wallet` — its settlement
 * balance is a ledger-only account created here on approval (see
 * merchant.model.js's header comment and
 * packages/financial-core/src/chartOfAccounts.js's
 * `merchantSettlementAccountCode`).
 */

function assertKybTransition(from, to) {
  const allowed = MERCHANT_KYB_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw ApiError.conflict(`Cannot move merchant KYB from "${from}" to "${to}".`);
  }
}

function assertStatusTransition(from, to) {
  const allowed = MERCHANT_STATUS_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw ApiError.conflict(`Cannot move merchant account from "${from}" to "${to}".`);
  }
}

function pushHistory(merchant, { kybStatus = null, status = null, changedBy = null, note = null }) {
  merchant.history.push({ kybStatus, status, changedAt: new Date(), changedBy, note });
}

export function serializeMerchant(merchant) {
  return {
    id: merchant.id,
    ownerUserId: String(merchant.ownerUserId),
    businessName: merchant.businessName,
    businessType: merchant.businessType,
    businessCategory: merchant.businessCategory,
    registrationNumber: merchant.registrationNumber,
    contactPhone: merchant.contactPhone,
    contactEmail: merchant.contactEmail,
    address: merchant.address,
    settlementCurrencies: merchant.settlementCurrencies,
    kybStatus: merchant.kybStatus,
    kybDocumentIds: (merchant.kybDocumentIds || []).map(String),
    kybReason: merchant.kybReason,
    status: merchant.status,
    discountRateBps: merchant.discountRateBps,
    approvedAt: merchant.approvedAt,
    suspendedAt: merchant.suspendedAt,
    suspendedReason: merchant.suspendedReason,
    closedAt: merchant.closedAt,
    history: merchant.history,
    createdAt: merchant.createdAt,
    updatedAt: merchant.updatedAt,
  };
}

export async function registerMerchant(input, ctx) {
  const { businessName, businessType, businessCategory, registrationNumber, contactPhone, contactEmail, address } = input;

  const merchant = await Merchant.create({
    ownerUserId: ctx.actor.sub,
    businessName,
    businessType,
    businessCategory,
    registrationNumber: registrationNumber || null,
    contactPhone,
    contactEmail: contactEmail || null,
    address: address || null,
    settlementCurrencies: [],
    kybStatus: MERCHANT_KYB_STATUS.NOT_SUBMITTED,
    kybDocumentIds: [],
    kybReason: null,
    status: MERCHANT_STATUS.PENDING_APPROVAL,
    discountRateBps: null,
    history: [{ kybStatus: MERCHANT_KYB_STATUS.NOT_SUBMITTED, status: MERCHANT_STATUS.PENDING_APPROVAL, changedAt: new Date(), changedBy: ctx.actor.sub, note: 'Merchant registered' }],
    approvedAt: null,
    approvedBy: null,
    suspendedAt: null,
    suspendedReason: null,
    closedAt: null,
  });

  const user = await User.findById(ctx.actor.sub);
  if (user && !user.roles.includes(ROLES.MERCHANT)) {
    user.roles = [...user.roles, ROLES.MERCHANT];
    await user.save();
  }

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.registered',
    entityType: 'Merchant',
    entityId: merchant.id,
    correlationId: ctx.correlationId,
    after: serializeMerchant(merchant),
  });

  return serializeMerchant(merchant);
}

async function loadOwnedMerchantOr404(merchantId, ownerUserId) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  if (String(merchant.ownerUserId) !== String(ownerUserId)) {
    throw ApiError.forbidden('You do not have access to this merchant account');
  }
  return merchant;
}

export async function getMerchant(merchantId, actor) {
  const merchant = await loadOwnedMerchantOr404(merchantId, actor.sub);
  return serializeMerchant(merchant);
}

export async function listMerchantsForOwner(ownerUserId) {
  const merchants = await Merchant.find({ ownerUserId });
  return merchants.map(serializeMerchant);
}

export async function updateBusinessProfile(merchantId, updates, ctx) {
  const merchant = await loadOwnedMerchantOr404(merchantId, ctx.actor.sub);
  if (merchant.status === MERCHANT_STATUS.CLOSED) {
    throw ApiError.conflict('This merchant account is closed');
  }
  const editable = ['businessName', 'businessCategory', 'contactPhone', 'contactEmail', 'address'];
  for (const key of editable) {
    if (updates[key] !== undefined) merchant[key] = updates[key];
  }
  await merchant.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.profile_updated',
    entityType: 'Merchant',
    entityId: merchant.id,
    correlationId: ctx.correlationId,
    after: serializeMerchant(merchant),
  });
  return serializeMerchant(merchant);
}

// ---------------------------------------------------------------------------
// KYB submission (brief: "Merchant KYC/KYB status")
// ---------------------------------------------------------------------------

export async function submitKyb(merchantId, { documentIds }, ctx) {
  const merchant = await loadOwnedMerchantOr404(merchantId, ctx.actor.sub);
  assertKybTransition(merchant.kybStatus, MERCHANT_KYB_STATUS.SUBMITTED);

  const documents = await IdentityDocument.find({ userId: ctx.actor.sub });
  const owned = documents.filter((d) => documentIds.includes(d.id) && MERCHANT_KYB_DOCUMENT_TYPES.includes(d.docType));
  if (owned.length !== documentIds.length) {
    throw ApiError.badRequest('One or more document ids are invalid, not owned by you, or not a recognised business-document type.');
  }

  merchant.kybDocumentIds = documentIds;
  merchant.kybStatus = MERCHANT_KYB_STATUS.SUBMITTED;
  merchant.kybReason = null;
  pushHistory(merchant, { kybStatus: MERCHANT_KYB_STATUS.SUBMITTED, changedBy: ctx.actor.sub, note: 'KYB submitted by merchant owner' });

  // Routed straight to a human compliance review — unlike individual KYC,
  // this MVP models no automated business-verification vendor (the brief
  // asks for a KYC/KYB "status" and an "approval workflow", not a sandbox
  // business-verification provider), so a compliance decision is always
  // required; see documentation/13_M08_M09_Merchant_USSD_SMS_Implementation.md.
  assertKybTransition(MERCHANT_KYB_STATUS.SUBMITTED, MERCHANT_KYB_STATUS.UNDER_REVIEW);
  merchant.kybStatus = MERCHANT_KYB_STATUS.UNDER_REVIEW;
  pushHistory(merchant, { kybStatus: MERCHANT_KYB_STATUS.UNDER_REVIEW, note: 'Routed to compliance review' });
  await merchant.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.kyb_submitted',
    entityType: 'Merchant',
    entityId: merchant.id,
    correlationId: ctx.correlationId,
  });
  return serializeMerchant(merchant);
}

// ---------------------------------------------------------------------------
// Admin: approval workflow (brief: "Merchant approval workflow")
// ---------------------------------------------------------------------------

export async function adminListMerchants({ status, kybStatus } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (kybStatus) filter.kybStatus = kybStatus;
  const merchants = await Merchant.find(filter);
  return merchants.map(serializeMerchant);
}

export async function adminGetMerchant(merchantId) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  return serializeMerchant(merchant);
}

/** Approve or reject a merchant's KYB submission; approval also activates the merchant account and provisions its ledger settlement accounts for every active currency. */
export async function decideKyb(merchantId, { decision, note }, ctx) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  if (merchant.kybStatus !== MERCHANT_KYB_STATUS.UNDER_REVIEW) {
    throw ApiError.conflict(`Merchant KYB is "${merchant.kybStatus}", not under review`);
  }

  if (decision === 'approve') {
    assertKybTransition(merchant.kybStatus, MERCHANT_KYB_STATUS.APPROVED);
    merchant.kybStatus = MERCHANT_KYB_STATUS.APPROVED;
    pushHistory(merchant, { kybStatus: MERCHANT_KYB_STATUS.APPROVED, changedBy: ctx.actor.sub, note });

    assertStatusTransition(merchant.status, MERCHANT_STATUS.ACTIVE);
    merchant.status = MERCHANT_STATUS.ACTIVE;
    merchant.approvedAt = new Date();
    merchant.approvedBy = ctx.actor.sub;
    pushHistory(merchant, { status: MERCHANT_STATUS.ACTIVE, changedBy: ctx.actor.sub, note: 'Approved — merchant account activated' });

    for (const currency of ACTIVE_CURRENCIES) {
      await getOrCreateAccount({
        code: merchantSettlementAccountCode(merchant.id, currency),
        type: 'liability',
        currency,
        ownerType: 'merchant',
        ownerId: String(merchant.id),
      });
    }
    merchant.settlementCurrencies = [...ACTIVE_CURRENCIES];
  } else if (decision === 'reject') {
    assertKybTransition(merchant.kybStatus, MERCHANT_KYB_STATUS.REJECTED);
    merchant.kybStatus = MERCHANT_KYB_STATUS.REJECTED;
    merchant.kybReason = note || 'Rejected by compliance review';
    pushHistory(merchant, { kybStatus: MERCHANT_KYB_STATUS.REJECTED, changedBy: ctx.actor.sub, note });

    assertStatusTransition(merchant.status, MERCHANT_STATUS.REJECTED);
    merchant.status = MERCHANT_STATUS.REJECTED;
    pushHistory(merchant, { status: MERCHANT_STATUS.REJECTED, changedBy: ctx.actor.sub, note });
  } else if (decision === 'request_more_info') {
    assertKybTransition(merchant.kybStatus, MERCHANT_KYB_STATUS.ADDITIONAL_INFO_REQUIRED);
    merchant.kybStatus = MERCHANT_KYB_STATUS.ADDITIONAL_INFO_REQUIRED;
    merchant.kybReason = note || 'Additional information required';
    pushHistory(merchant, { kybStatus: MERCHANT_KYB_STATUS.ADDITIONAL_INFO_REQUIRED, changedBy: ctx.actor.sub, note });
  } else {
    throw ApiError.badRequest(`Unknown decision "${decision}"`);
  }

  await merchant.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.kyb_decision',
    entityType: 'Merchant',
    entityId: merchant.id,
    correlationId: ctx.correlationId,
    after: { kybStatus: merchant.kybStatus, status: merchant.status, note },
  });
  return serializeMerchant(merchant);
}

export async function adminSetMerchantStatus(merchantId, { status, reason }, ctx) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  assertStatusTransition(merchant.status, status);

  merchant.status = status;
  if (status === MERCHANT_STATUS.SUSPENDED) {
    merchant.suspendedAt = new Date();
    merchant.suspendedReason = reason || null;
  }
  if (status === MERCHANT_STATUS.ACTIVE && merchant.suspendedAt) {
    merchant.suspendedAt = null;
    merchant.suspendedReason = null;
  }
  if (status === MERCHANT_STATUS.CLOSED) {
    merchant.closedAt = new Date();
  }
  pushHistory(merchant, { status, changedBy: ctx.actor.sub, note: reason || null });
  await merchant.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.status_changed',
    entityType: 'Merchant',
    entityId: merchant.id,
    correlationId: ctx.correlationId,
    after: { status, reason },
  });
  return serializeMerchant(merchant);
}

// ---------------------------------------------------------------------------
// Settlement balance + transaction/settlement history + reporting
// (brief: "Merchant dashboard", "Transaction history", "Settlement history",
// "Daily and monthly reporting")
// ---------------------------------------------------------------------------

export async function getSettlementBalance(merchantId, currency, actor) {
  await loadOwnedMerchantOr404(merchantId, actor.sub);
  assertCurrencyActive(currency);
  const code = merchantSettlementAccountCode(merchantId, currency);
  const account = await getAccountByCode(code);
  if (!account) {
    return { currency, ledgerMinor: '0', accountCode: code };
  }
  const recon = await reconcileAccount(account.id);
  return { currency, ledgerMinor: recon.recomputedLedgerMinorUnits.toString(), accountCode: code };
}

export async function listTransactions(merchantId, actor, { status } = {}) {
  await loadOwnedMerchantOr404(merchantId, actor.sub);
  const filter = { merchantId, type: PAYMENT_TYPE.MERCHANT_PAYMENT };
  if (status) filter.status = status;
  const payments = await Payment.find(filter);
  return payments
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((p) => serializeMerchantPayment(p));
}

function serializeMerchantPayment(payment) {
  const feeMinor = BigInt(payment.feeMinor || '0');
  const amountMinor = BigInt(payment.amountMinor || '0');
  return {
    id: payment.id,
    status: payment.status,
    currency: payment.currency,
    amountMinor: payment.amountMinor,
    feeMinor: payment.feeMinor,
    netMinor: (amountMinor - feeMinor).toString(),
    receiptNumber: payment.receiptNumber,
    merchantPaymentRequestId: payment.merchantPaymentRequestId ? String(payment.merchantPaymentRequestId) : null,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

/** Settlement history is the same underlying Payment set, filtered to settled payments only — the merchant's realized, settled proceeds (brief: "Settlement history"). */
export async function listSettlements(merchantId, actor) {
  return listTransactions(merchantId, actor, { status: PAYMENT_STATUS.SETTLED });
}

function dateKey(date, granularity) {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  if (granularity === 'month') return `${y}-${m}`;
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Daily/monthly reporting (brief). Computed in application code over the
 * settled-payment set rather than a database aggregation pipeline — the
 * in-memory test double used throughout this codebase's test suite has no
 * `aggregate()` support, matching the same "range/grouping logic lives in
 * JS, not the query" convention already established (see otp.service.js's
 * resend-cooldown comment and payment.service.js's stale-payment sweep).
 */
export async function getReport(merchantId, actor, { granularity = 'day', from, to } = {}) {
  await loadOwnedMerchantOr404(merchantId, actor.sub);
  const settled = await Payment.find({ merchantId, type: PAYMENT_TYPE.MERCHANT_PAYMENT, status: PAYMENT_STATUS.SETTLED });
  const fromMs = from ? new Date(from).getTime() : -Infinity;
  const toMs = to ? new Date(to).getTime() : Infinity;

  const buckets = new Map();
  for (const payment of settled) {
    const ts = new Date(payment.updatedAt).getTime();
    if (ts < fromMs || ts > toMs) continue;
    const key = dateKey(payment.updatedAt, granularity);
    const bucket = buckets.get(key) || { period: key, currency: payment.currency, count: 0, grossMinor: 0n, feeMinor: 0n, netMinor: 0n };
    bucket.count += 1;
    bucket.grossMinor += BigInt(payment.amountMinor);
    bucket.feeMinor += BigInt(payment.feeMinor || '0');
    bucket.netMinor += BigInt(payment.amountMinor) - BigInt(payment.feeMinor || '0');
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .map((b) => ({ ...b, grossMinor: b.grossMinor.toString(), feeMinor: b.feeMinor.toString(), netMinor: b.netMinor.toString() }))
    .sort((a, b) => (a.period < b.period ? -1 : 1));
}

/**
 * Admin-side equivalents of getSettlementBalance/listTransactions/
 * listSettlements/getReport (Module M10 "Merchant Management: View merchant
 * transactions. / View settlement records."), for a reviewer who is not the
 * merchant's owner — the owner-facing functions above 403 for anyone else
 * by design (loadOwnedMerchantOr404), so a MERCHANT_REVIEWER_ROLES caller
 * needs its own, ownership-check-free read path onto the exact same
 * underlying Payment records. No admin function in this file ever writes
 * to a merchant's settlement balance or transaction set — these are
 * read-only, mirroring ledgerAdminService's own read/write split.
 */
async function loadMerchantOr404(merchantId) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  return merchant;
}

export async function adminGetSettlementBalance(merchantId, currency) {
  await loadMerchantOr404(merchantId);
  assertCurrencyActive(currency);
  const code = merchantSettlementAccountCode(merchantId, currency);
  const account = await getAccountByCode(code);
  if (!account) return { currency, ledgerMinor: '0', accountCode: code };
  const recon = await reconcileAccount(account.id);
  return { currency, ledgerMinor: recon.recomputedLedgerMinorUnits.toString(), accountCode: code };
}

export async function adminListTransactions(merchantId, { status } = {}) {
  await loadMerchantOr404(merchantId);
  const filter = { merchantId, type: PAYMENT_TYPE.MERCHANT_PAYMENT };
  if (status) filter.status = status;
  const payments = await Payment.find(filter);
  return payments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(serializeMerchantPayment);
}

export async function adminListSettlements(merchantId) {
  return adminListTransactions(merchantId, { status: PAYMENT_STATUS.SETTLED });
}

export async function adminGetReport(merchantId, { granularity = 'day', from, to } = {}) {
  await loadMerchantOr404(merchantId);
  const settled = await Payment.find({ merchantId, type: PAYMENT_TYPE.MERCHANT_PAYMENT, status: PAYMENT_STATUS.SETTLED });
  const fromMs = from ? new Date(from).getTime() : -Infinity;
  const toMs = to ? new Date(to).getTime() : Infinity;

  const buckets = new Map();
  for (const payment of settled) {
    const ts = new Date(payment.updatedAt).getTime();
    if (ts < fromMs || ts > toMs) continue;
    const key = dateKey(payment.updatedAt, granularity);
    const bucket = buckets.get(key) || { period: key, currency: payment.currency, count: 0, grossMinor: 0n, feeMinor: 0n, netMinor: 0n };
    bucket.count += 1;
    bucket.grossMinor += BigInt(payment.amountMinor);
    bucket.feeMinor += BigInt(payment.feeMinor || '0');
    bucket.netMinor += BigInt(payment.amountMinor) - BigInt(payment.feeMinor || '0');
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .map((b) => ({ ...b, grossMinor: b.grossMinor.toString(), feeMinor: b.feeMinor.toString(), netMinor: b.netMinor.toString() }))
    .sort((a, b) => (a.period < b.period ? -1 : 1));
}

export default {
  registerMerchant,
  getMerchant,
  listMerchantsForOwner,
  updateBusinessProfile,
  submitKyb,
  adminListMerchants,
  adminGetMerchant,
  decideKyb,
  adminSetMerchantStatus,
  getSettlementBalance,
  listTransactions,
  listSettlements,
  getReport,
  adminGetSettlementBalance,
  adminListTransactions,
  adminListSettlements,
  adminGetReport,
  serializeMerchant,
};
