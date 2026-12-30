import { User } from '../../models/user.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { Payment } from '../../models/payment.model.js';
import { Merchant } from '../../models/merchant.model.js';
import { AuditEvent } from '../../models/auditEvent.model.js';
import { KycCase } from '../../models/kycCase.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { maskForRole } from '../../utils/mask.js';
import { publicProfile } from '../auth/auth.service.js';
import { listDocuments } from '../kyc/kyc.service.js';
import { KYC_STATUS, ACCOUNT_STATUS } from '../../constants/status.js';
import { ADMIN_PORTAL_ROLES, isStaff } from '../../constants/roles.js';
import { WALLET_STATUS } from '../../constants/finance.js';
import { PAYMENT_STATUS } from '../../constants/payments.js';
import { MERCHANT_STATUS } from '../../constants/merchants.js';

/**
 * Admin Operations Platform backend (Module M10): the Dashboard, Customer
 * Management and the customer-facing half of Financial Operations. Every
 * read here is computed in application code over the in-memory Mongoose
 * fakes the test suite uses (no `aggregate()` support), matching the same
 * convention merchant.service.js's own daily/monthly reporting already
 * established.
 */

// ---------------------------------------------------------------------------
// Dashboard (brief: 12 named metrics)
// ---------------------------------------------------------------------------

/**
 * A payment is flagged as a "risk alert" candidate the same way payment
 * orchestration (M07) already flags one for human compliance review —
 * reusing that existing signal rather than inventing a second, parallel
 * risk-scoring concept. A merchant stuck "under_review"/"additional_info_required"
 * past a week, and a wallet frozen for longer than a week without a
 * resolution, are the other two sources: all three are operationally the
 * same thing — "something a human should look at soon."
 */
const RISK_STALE_DAYS = 7;

export async function getDashboardMetrics() {
  const [allUsers, allWallets, allPayments, allMerchants] = await Promise.all([
    User.find({}),
    Wallet.find({}),
    Payment.find({}),
    Merchant.find({}),
  ]);

  const customers = allUsers.filter((u) => !isStaff(u.roles));
  const totalCustomers = customers.length;
  const activeCustomers = customers.filter((u) => u.status === ACCOUNT_STATUS.ACTIVE).length;
  const activeWallets = allWallets.filter((w) => w.status === WALLET_STATUS.ACTIVE).length;
  const kycPending = allUsers.filter((u) =>
    [KYC_STATUS.SUBMITTED, KYC_STATUS.UNDER_REVIEW, KYC_STATUS.ADDITIONAL_INFO_REQUIRED].includes(u.kycStatus),
  ).length;
  const kycApproved = allUsers.filter((u) => u.kycStatus === KYC_STATUS.APPROVED).length;

  const settledPayments = allPayments.filter((p) => p.status === PAYMENT_STATUS.SETTLED);
  const failedPayments = allPayments.filter((p) => [PAYMENT_STATUS.FAILED, PAYMENT_STATUS.REJECTED].includes(p.status));
  const totalTransactionVolumeByCurrency = new Map();
  for (const p of settledPayments) {
    const prior = totalTransactionVolumeByCurrency.get(p.currency) || 0n;
    totalTransactionVolumeByCurrency.set(p.currency, prior + BigInt(p.amountMinor));
  }

  const merchantCount = allMerchants.length;
  const activeMerchantCount = allMerchants.filter((m) => m.status === MERCHANT_STATUS.ACTIVE).length;

  const walletCurrencyDistribution = new Map();
  for (const w of allWallets) {
    walletCurrencyDistribution.set(w.currency, (walletCurrencyDistribution.get(w.currency) || 0) + 1);
  }

  // Transaction trends: settled-payment count + volume per UTC day, last 14 days.
  const trendDays = 14;
  const now = Date.now();
  const dayBuckets = new Map();
  for (let i = trendDays - 1; i >= 0; i -= 1) {
    const key = new Date(now - i * 86400000).toISOString().slice(0, 10);
    dayBuckets.set(key, { date: key, count: 0, volumeMinorByCurrency: {} });
  }
  for (const p of settledPayments) {
    const key = new Date(p.updatedAt).toISOString().slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (!bucket) continue; // outside the trend window
    bucket.count += 1;
    bucket.volumeMinorByCurrency[p.currency] = (BigInt(bucket.volumeMinorByCurrency[p.currency] || '0') + BigInt(p.amountMinor)).toString();
  }

  const staleCutoff = now - RISK_STALE_DAYS * 86400000;
  const riskAlerts = [
    ...allPayments
      .filter((p) => p.status === PAYMENT_STATUS.UNDER_REVIEW)
      .map((p) => ({ type: 'payment_under_review', entityType: 'Payment', entityId: p.id, since: p.updatedAt })),
    ...allMerchants
      .filter(
        (m) =>
          [MERCHANT_STATUS.PENDING_APPROVAL].includes(m.status) &&
          ['submitted', 'under_review', 'additional_info_required'].includes(m.kybStatus) &&
          new Date(m.updatedAt).getTime() < staleCutoff,
      )
      .map((m) => ({ type: 'merchant_kyb_stale', entityType: 'Merchant', entityId: m.id, since: m.updatedAt })),
    ...allWallets
      .filter((w) => w.status === WALLET_STATUS.FROZEN && w.frozenAt && new Date(w.frozenAt).getTime() < staleCutoff)
      .map((w) => ({ type: 'wallet_frozen_stale', entityType: 'Wallet', entityId: w.id, since: w.frozenAt })),
  ];

  return {
    customers: { total: totalCustomers, active: activeCustomers },
    wallets: { active: activeWallets, currencyDistribution: Object.fromEntries(walletCurrencyDistribution) },
    kyc: { pending: kycPending, approved: kycApproved },
    transactions: {
      totalVolumeMinorByCurrency: Object.fromEntries([...totalTransactionVolumeByCurrency].map(([k, v]) => [k, v.toString()])),
      successful: settledPayments.length,
      failed: failedPayments.length,
      trend: [...dayBuckets.values()],
    },
    merchants: { total: merchantCount, active: activeMerchantCount },
    riskAlerts,
  };
}

// ---------------------------------------------------------------------------
// Customer management (brief: search / profile / KYC status / audit history)
// ---------------------------------------------------------------------------

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isObjectId = (text) => /^[0-9a-f]{24}$/i.test(text);

/** Everyone with an account, newest first: customers, shops and staff. */
export async function searchCustomers({ q, type, status, kycStatus, page = 1, limit = 50 } = {}, actorRoles = []) {
  const filter = {};
  if (q) {
    const contains = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ phone: contains }, { email: contains }, { legalName: contains }, ...(isObjectId(q) ? [{ _id: q }] : [])];
  }
  if (type === 'staff') filter.roles = { $in: ADMIN_PORTAL_ROLES };
  if (type === 'customer') filter.roles = { $nin: ADMIN_PORTAL_ROLES };
  if (status) filter.status = status;
  if (kycStatus) filter.kycStatus = kycStatus;

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return { customers: users.map((u) => adminProfile(u, actorRoles)), total, page, limit };
}

/** The customer's own profile fields plus what only staff see, masked for the caller's roles. */
function adminProfile(user, actorRoles) {
  return maskForRole({ ...publicProfile(user), createdAt: user.createdAt, lastActiveAt: user.lastActiveAt || null }, actorRoles);
}

export async function getCustomerProfile(userId, actorRoles = []) {
  const user = await User.findById(userId).select('+pinHash');
  if (!user) throw ApiError.notFound('Customer not found');
  const wallets = await Wallet.find({ ownerUserId: userId });
  return {
    ...adminProfile(user, actorRoles),
    wallets: wallets.map((w) => ({ id: w.id, currency: w.currency, status: w.status, visibility: w.visibility })),
  };
}

/** Restricted: reuses the exact same reviewer check kyc.service.js's own createDocumentAccessToken already enforces — see admin.routes.js's KYC_REVIEWER_ROLES gate on this route. */
export async function listCustomerDocuments(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('Customer not found');
  return listDocuments(userId);
}

const ACTION_BY_CATEGORY = {
  sign_in: /^(auth|device)\./,
  money: /^(payment|wallet|fx|card|savings|beneficiary)\./,
  identity: /^kyc\./,
};

// The parts of an event that help explain it. The full before/after records stay in the database,
// because they can hold other people's phone and account numbers.
const DETAIL_FIELDS = ['status', 'roles', 'reason', 'note', 'amountMinor', 'currency', 'rail', 'type', 'last4', 'docType', 'mode'];

function pickDetails(record) {
  if (!record || typeof record !== 'object') return null;
  const kept = DETAIL_FIELDS.filter((f) => record[f] !== undefined && record[f] !== null && record[f] !== '').map((f) => [f, record[f]]);
  return kept.length ? Object.fromEntries(kept) : null;
}

/** Events for a screen: adds the names of the people involved, masked for the caller's roles. */
async function describeEvents(events, viewerRoles) {
  const idsOf = (e) => [e.actorId && String(e.actorId), e.entityType === 'User' && e.entityId].filter(Boolean);
  const ids = [...new Set(events.flatMap(idsOf))];
  const people = ids.length ? await User.find({ _id: { $in: ids } }) : [];
  const byId = new Map(
    people.map((u) => {
      const { id, legalName, phone } = maskForRole({ id: String(u.id), legalName: u.legalName, phone: u.phone }, viewerRoles);
      return [id, { id, name: legalName, phone }];
    }),
  );
  return events.map((e) => ({
    id: e.id,
    actorId: e.actorId ? String(e.actorId) : null,
    actorRoles: e.actorRoles,
    actor: byId.get(String(e.actorId)) || null,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId,
    subject: e.entityType === 'User' ? byId.get(e.entityId) || null : null,
    before: pickDetails(e.before),
    after: pickDetails(e.after),
    ipAddress: e.ipAddress,
    approval: e.approval || null,
    createdAt: e.createdAt,
  }));
}

/** Everything a person did, plus everything done to their account, wallets and identity check. */
async function activityOf(userId) {
  const [wallets, kycCase] = await Promise.all([Wallet.find({ ownerUserId: userId }), KycCase.findOne({ userId })]);
  return [
    { actorId: userId },
    { entityType: 'User', entityId: String(userId) },
    ...(wallets.length ? [{ entityType: 'Wallet', entityId: { $in: wallets.map((w) => String(w.id)) } }] : []),
    ...(kycCase ? [{ entityType: 'KycCase', entityId: String(kycCase.id) }] : []),
  ];
}

/** One person's activity, newest first. Brief: "View customer audit history." */
export async function getCustomerAuditHistory(userId, { limit = 100 } = {}, viewerRoles = []) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('Customer not found');
  const events = await AuditEvent.find({ $or: await activityOf(userId) }).sort({ createdAt: -1 }).limit(limit);
  return describeEvents(events, viewerRoles);
}

/** Activity across the whole platform, newest first, narrowed by any of the filters. */
export async function listAuditEvents(
  { userId, actorId, category, entityType, entityId, action, from, to, page = 1, limit = 100 } = {},
  viewerRoles = [],
) {
  const filter = {};
  if (userId) filter.$or = await activityOf(userId);
  if (actorId) filter.actorId = actorId;
  if (category === 'staff') filter.actorRoles = { $in: ADMIN_PORTAL_ROLES };
  else if (category) filter.action = { $regex: ACTION_BY_CATEGORY[category] };
  if (action) filter.action = { $regex: escapeRegex(action), $options: 'i' };
  if (entityType) filter.entityType = entityType;
  if (entityId) filter.entityId = entityId;
  if (from || to) filter.createdAt = { ...(from && { $gte: from }), ...(to && { $lt: to }) };

  // One extra row tells whether there is a next page, without counting a very large collection.
  const events = await AuditEvent.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit + 1);
  return { events: await describeEvents(events.slice(0, limit), viewerRoles), page, hasMore: events.length > limit };
}

export default {
  getDashboardMetrics,
  searchCustomers,
  getCustomerProfile,
  listCustomerDocuments,
  getCustomerAuditHistory,
  listAuditEvents,
};
