/**
 * Merchant & E-Payments (Module M08). A Merchant is a business profile
 * owned by an existing Beelapay customer (the registering user — "owner").
 * A merchant never gets its own Mongoose `Wallet` document: its settlement
 * balance is a ledger-only account (`MERCHANT_SETTLEMENT:<merchantId>:<currency>`,
 * see packages/financial-core/src/chartOfAccounts.js), matching the chart
 * of accounts already laid out in 04_Financial_Ledger_Design.md Section 2 —
 * "Merchant liability | MERCHANT_SETTLEMENT:<merchantId>:<currency>".
 */

/** KYB (Know-Your-Business) document review workflow — deliberately mirrors KYC_STATUS/KYC_TRANSITIONS (constants/status.js) exactly, since it is the same sandbox-only, never-auto-approved review pattern applied to a business instead of an individual. */
export const MERCHANT_KYB_STATUS = Object.freeze({
  NOT_SUBMITTED: 'not_submitted',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  ADDITIONAL_INFO_REQUIRED: 'additional_info_required',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

export const MERCHANT_KYB_TRANSITIONS = Object.freeze({
  [MERCHANT_KYB_STATUS.NOT_SUBMITTED]: [MERCHANT_KYB_STATUS.SUBMITTED],
  [MERCHANT_KYB_STATUS.SUBMITTED]: [MERCHANT_KYB_STATUS.UNDER_REVIEW],
  [MERCHANT_KYB_STATUS.UNDER_REVIEW]: [
    MERCHANT_KYB_STATUS.ADDITIONAL_INFO_REQUIRED,
    MERCHANT_KYB_STATUS.APPROVED,
    MERCHANT_KYB_STATUS.REJECTED,
  ],
  [MERCHANT_KYB_STATUS.ADDITIONAL_INFO_REQUIRED]: [MERCHANT_KYB_STATUS.SUBMITTED],
  [MERCHANT_KYB_STATUS.APPROVED]: [],
  [MERCHANT_KYB_STATUS.REJECTED]: [MERCHANT_KYB_STATUS.SUBMITTED],
});

/**
 * Overall merchant account status — distinct from kybStatus: a merchant can
 * only transact (generate QR payment requests, receive merchant payments)
 * while `status === ACTIVE`, which is only reachable once kybStatus is
 * APPROVED (brief: "Merchant approval workflow").
 */
export const MERCHANT_STATUS = Object.freeze({
  PENDING_APPROVAL: 'pending_approval',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  REJECTED: 'rejected',
  CLOSED: 'closed',
});

export const MERCHANT_STATUS_TRANSITIONS = Object.freeze({
  [MERCHANT_STATUS.PENDING_APPROVAL]: [MERCHANT_STATUS.ACTIVE, MERCHANT_STATUS.REJECTED],
  [MERCHANT_STATUS.ACTIVE]: [MERCHANT_STATUS.SUSPENDED, MERCHANT_STATUS.CLOSED],
  [MERCHANT_STATUS.SUSPENDED]: [MERCHANT_STATUS.ACTIVE, MERCHANT_STATUS.CLOSED],
  [MERCHANT_STATUS.REJECTED]: [MERCHANT_STATUS.PENDING_APPROVAL], // resubmission after fixing KYB
  [MERCHANT_STATUS.CLOSED]: [],
});

export const MERCHANT_BUSINESS_TYPES = Object.freeze([
  'sole_proprietor',
  'partnership',
  'limited_company',
  'ngo',
  'other',
]);

export const MERCHANT_BUSINESS_CATEGORIES = Object.freeze([
  'retail',
  'hospitality',
  'transport',
  'utilities',
  'agriculture',
  'services',
  'other',
]);

/** Business-specific document types, layered onto the existing identity-document upload pipeline (services/privateStorage.js, IdentityDocument model) rather than a parallel upload stack. */
export const MERCHANT_KYB_DOCUMENT_TYPES = Object.freeze([
  'business_registration_certificate',
  'tax_registration_certificate',
  'proof_of_business_address',
  'owner_identity_document',
]);

/** QR / dynamic payment-request lifecycle. */
export const QR_PAYMENT_REQUEST_STATUS = Object.freeze({
  ACTIVE: 'active',
  PAID: 'paid',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
});

export const QR_PAYMENT_REQUEST_TRANSITIONS = Object.freeze({
  [QR_PAYMENT_REQUEST_STATUS.ACTIVE]: [QR_PAYMENT_REQUEST_STATUS.PAID, QR_PAYMENT_REQUEST_STATUS.EXPIRED, QR_PAYMENT_REQUEST_STATUS.CANCELLED],
  [QR_PAYMENT_REQUEST_STATUS.PAID]: [],
  [QR_PAYMENT_REQUEST_STATUS.EXPIRED]: [],
  [QR_PAYMENT_REQUEST_STATUS.CANCELLED]: [],
});

/** How long a dynamic QR payment request stays payable before it auto-expires. */
export const QR_PAYMENT_REQUEST_TTL_SECONDS = 600; // 10 minutes

/** Merchant-initiated refund request on a settled merchant payment — a request for a finance_operator/admin/super_admin to action, never auto-approved (mirrors the admin-only refund scope decision already made for M07's own customer-initiated-dispute gap). */
export const REFUND_REQUEST_STATUS = Object.freeze({
  PENDING: 'pending',
  // Module M10: a finance_operator has endorsed the request and filed a
  // maker-checker ApprovalRequest for it; awaiting a *different* person
  // (finance_approver/admin/super_admin) to actually approve it before any
  // money moves.
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

export default {
  MERCHANT_KYB_STATUS,
  MERCHANT_KYB_TRANSITIONS,
  MERCHANT_STATUS,
  MERCHANT_STATUS_TRANSITIONS,
  MERCHANT_BUSINESS_TYPES,
  MERCHANT_BUSINESS_CATEGORIES,
  MERCHANT_KYB_DOCUMENT_TYPES,
  QR_PAYMENT_REQUEST_STATUS,
  QR_PAYMENT_REQUEST_TRANSITIONS,
  QR_PAYMENT_REQUEST_TTL_SECONDS,
  REFUND_REQUEST_STATUS,
};
