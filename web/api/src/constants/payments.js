/**
 * Payment Orchestration (Module M07). A "payment" is the customer-facing
 * envelope around one money movement — it may execute entirely internally
 * (a ledger posting only) or via an external rail (a payout through a mock
 * provider adapter, settled asynchronously by a webhook callback). Its
 * status is a Mongo-side concept, deliberately separate from (and a
 * superset of) the Postgres ledger's own `transactions.state` — the ledger
 * knows nothing about "payments", only about balanced postings; this layer
 * adds the customer lifecycle, compliance screening, provider orchestration
 * and notifications around that posting.
 */

/** How the money actually moves. */
export const PAYMENT_TYPE = Object.freeze({
  WALLET_TRANSFER: 'wallet_transfer', // between two of the same customer's own wallets (same currency)
  P2P_TRANSFER: 'p2p_transfer', // BeelaPay-to-BeelaPay — a different customer's wallet, directly or via a saved beneficiary
  EXTERNAL_PAYOUT: 'external_payout', // out to a bank/SSIPSS account or a mobile-money account via a provider adapter
  MERCHANT_PAYMENT: 'merchant_payment', // M08: a customer paying a merchant, via a dynamic QR payment request or a merchant short-code entered on USSD
  CARD_PURCHASE: 'card_purchase', // a BeelaPay Card used at a shop or online, reported by the card issuer — see modules/cards/cardPurchase.service.js
  WALLET_DEPOSIT: 'wallet_deposit', // mobile app "add/fund money": a cash-in from a bank/mobile-money rail — see modules/payments/deposit.service.js
});

/** Which rail executes the movement. 'internal' and 'merchant_qr' never touch a provider adapter. */
export const PAYMENT_RAIL = Object.freeze({
  INTERNAL: 'internal',
  MERCHANT_QR: 'merchant_qr', // M08: settles instantly into the merchant's ledger settlement account, net of the merchant discount-rate fee
  CARD: 'card', // settles into the card issuer's settlement account
  BANK_SSIPSS: 'bank_ssipss', // South Sudan banking/payment rail via the SSIPSS switch
  MOBILE_MONEY_MOMO: 'mobile_money_momo',
  MOBILE_MONEY_MGURUSH: 'mobile_money_mgurush',
});

export const EXTERNAL_PAYMENT_RAILS = Object.freeze([
  PAYMENT_RAIL.BANK_SSIPSS,
  PAYMENT_RAIL.MOBILE_MONEY_MOMO,
  PAYMENT_RAIL.MOBILE_MONEY_MGURUSH,
]);

/**
 * The brief's exact lifecycle (INITIATED → VALIDATED → AUTHORIZED →
 * PROCESSING → POSTED → SETTLED) plus its additional states. Every
 * transition is checked against PAYMENT_TRANSITIONS below — there is no
 * code path that sets `payment.status` without going through
 * `assertTransition` first (see payment.service.js).
 */
export const PAYMENT_STATUS = Object.freeze({
  INITIATED: 'initiated',
  VALIDATED: 'validated',
  AUTHORIZED: 'authorized',
  PROCESSING: 'processing',
  POSTED: 'posted',
  SETTLED: 'settled',
  PENDING: 'pending', // processing, but stalled awaiting a provider callback (incl. simulated timeout) — needs manual exception recovery once stale
  FAILED: 'failed',
  REVERSED: 'reversed',
  REFUNDED: 'refunded',
  REJECTED: 'rejected',
  UNDER_REVIEW: 'under_review', // compliance screening flagged this payment; a compliance/finance_operator decision is required before it can proceed
});

/** Valid forward transitions — guards against an invalid/skipped state, mirroring KYC_TRANSITIONS/WALLET_TRANSITIONS. */
export const PAYMENT_TRANSITIONS = Object.freeze({
  [PAYMENT_STATUS.INITIATED]: [PAYMENT_STATUS.VALIDATED, PAYMENT_STATUS.REJECTED, PAYMENT_STATUS.FAILED],
  [PAYMENT_STATUS.VALIDATED]: [PAYMENT_STATUS.AUTHORIZED, PAYMENT_STATUS.UNDER_REVIEW, PAYMENT_STATUS.REJECTED, PAYMENT_STATUS.FAILED],
  [PAYMENT_STATUS.UNDER_REVIEW]: [PAYMENT_STATUS.AUTHORIZED, PAYMENT_STATUS.REJECTED],
  [PAYMENT_STATUS.AUTHORIZED]: [PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.FAILED],
  [PAYMENT_STATUS.PROCESSING]: [PAYMENT_STATUS.POSTED, PAYMENT_STATUS.PENDING, PAYMENT_STATUS.FAILED],
  [PAYMENT_STATUS.PENDING]: [PAYMENT_STATUS.POSTED, PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.FAILED],
  [PAYMENT_STATUS.POSTED]: [PAYMENT_STATUS.SETTLED, PAYMENT_STATUS.REVERSED],
  [PAYMENT_STATUS.SETTLED]: [PAYMENT_STATUS.REFUNDED, PAYMENT_STATUS.REVERSED],
  [PAYMENT_STATUS.FAILED]: [],
  [PAYMENT_STATUS.REJECTED]: [],
  [PAYMENT_STATUS.REVERSED]: [],
  [PAYMENT_STATUS.REFUNDED]: [],
});

/** Terminal states — a payment here never transitions again. */
export const PAYMENT_TERMINAL_STATUSES = Object.freeze([
  PAYMENT_STATUS.FAILED,
  PAYMENT_STATUS.REJECTED,
  PAYMENT_STATUS.REVERSED,
  PAYMENT_STATUS.REFUNDED,
]);

export const BENEFICIARY_TYPE = Object.freeze({
  INTERNAL: 'internal', // another BeelaPay customer, resolved by phone number to one of their wallets
  BANK_SSIPSS: PAYMENT_RAIL.BANK_SSIPSS,
  MOBILE_MONEY_MOMO: PAYMENT_RAIL.MOBILE_MONEY_MOMO,
  MOBILE_MONEY_MGURUSH: PAYMENT_RAIL.MOBILE_MONEY_MGURUSH,
});

export const BENEFICIARY_STATUS = Object.freeze({
  ACTIVE: 'active',
  REMOVED: 'removed',
});

export const COMPLIANCE_SCREENING_STATUS = Object.freeze({
  CLEAR: 'clear',
  UNDER_REVIEW: 'under_review',
  REJECTED: 'rejected',
});

/**
 * Sandbox compliance screening only (never a real sanctions/AML vendor —
 * consistent with the KYC module's own "sandbox only" instruction). Two
 * simple, documented rules: amount-based ("large transaction" review) and
 * a mock watchlist keyword match on the beneficiary's label/account
 * reference, so the behavior is deterministic and demonstrable in tests.
 */
export const COMPLIANCE_LARGE_TRANSACTION_THRESHOLD_MINOR = Object.freeze({
  SSP: 2_000_000_00n, // 2,000,000.00 SSP
  USD: 5_000_00n, // 5,000.00 USD
});
export const COMPLIANCE_MOCK_WATCHLIST_FRAGMENTS = Object.freeze(['SANCTIONED TEST ENTITY', 'OFAC-SANDBOX-HIT']);

/**
 * M08 merchant discount rate — the fee Beelapay retains on a QR/USSD
 * merchant payment, deducted from the merchant's settlement proceeds (never
 * charged to the customer on top of the price), expressed in basis points
 * of the payment amount. Illustrative placeholder, same spirit as
 * FX_DEFAULT_SPREAD_BPS — see 04_Financial_Ledger_Design.md Section 9 and
 * documentation/13_M08_M09_Merchant_USSD_SMS_Implementation.md.
 */
export const MERCHANT_DISCOUNT_RATE_BPS = 150; // 1.5%

/** The seven configurable mock-provider behaviors the brief asks for. */
export const PROVIDER_SIMULATION_MODE = Object.freeze({
  SUCCESS: 'success',
  FAILURE: 'failure',
  TIMEOUT: 'timeout',
  DELAYED: 'delayed',
  DUPLICATE_CALLBACK: 'duplicate_callback',
  INVALID_CALLBACK: 'invalid_callback',
  OUTAGE: 'outage',
});

export const PROVIDER_CALLBACK_OUTCOME = Object.freeze({
  SUCCESS: 'success',
  FAILURE: 'failure',
});

export const DEAD_LETTER_STATUS = Object.freeze({
  PENDING: 'pending',
  RESOLVED: 'resolved',
  DISCARDED: 'discarded',
});

export const DEAD_LETTER_KIND = Object.freeze({
  INVALID_SIGNATURE: 'invalid_signature',
  UNMATCHED_CALLBACK: 'unmatched_callback', // providerRef didn't match any known payment, or payment already terminal
  PROCESSING_ERROR: 'processing_error', // an unexpected exception while applying a valid, matched callback
  STALE_PENDING_PAYMENT: 'stale_pending_payment', // a payment stuck in PENDING/PROCESSING past the staleness threshold (e.g. simulated timeout)
});

export const NOTIFICATION_TYPE = Object.freeze({
  PAYMENT_SETTLED: 'payment_settled',
  PAYMENT_FAILED: 'payment_failed',
  PAYMENT_UNDER_REVIEW: 'payment_under_review',
  PAYMENT_REFUNDED: 'payment_refunded',
  PAYMENT_REVERSED: 'payment_reversed',
  CARD_UPDATED: 'card_updated',
  SAVINGS_INTEREST: 'savings_interest',
  AUTOMATIC_SAVING: 'automatic_saving',
  AUTOMATIC_SAVING_MISSED: 'automatic_saving_missed',
});

export default {
  PAYMENT_TYPE,
  PAYMENT_RAIL,
  EXTERNAL_PAYMENT_RAILS,
  PAYMENT_STATUS,
  PAYMENT_TRANSITIONS,
  PAYMENT_TERMINAL_STATUSES,
  BENEFICIARY_TYPE,
  BENEFICIARY_STATUS,
  COMPLIANCE_SCREENING_STATUS,
  COMPLIANCE_LARGE_TRANSACTION_THRESHOLD_MINOR,
  COMPLIANCE_MOCK_WATCHLIST_FRAGMENTS,
  MERCHANT_DISCOUNT_RATE_BPS,
  PROVIDER_SIMULATION_MODE,
  PROVIDER_CALLBACK_OUTCOME,
  DEAD_LETTER_STATUS,
  DEAD_LETTER_KIND,
  NOTIFICATION_TYPE,
};
