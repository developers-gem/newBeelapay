/**
 * Maker-checker ("four-eyes") approval workflow for sensitive financial
 * operations — Module M10 Access Control brief: "Implement maker-checker
 * approval for sensitive financial operations." / "No administrator
 * should be able to silently alter posted ledger records."
 *
 * Scope decision (documented here, and in
 * documentation/15_M10_M11_Admin_Operations_Access_Control_Implementation.md):
 * maker-checker is required for the handful of admin actions that reverse
 * or refund money already posted to the ledger, or that cut off a
 * customer's own access to their funds — reversal, refund, and wallet
 * freeze/unfreeze. It is deliberately NOT required for actions that don't
 * themselves move money or that are already a second-look decision over a
 * first-party request (merchant KYB decisions, customer KYC decisions,
 * dead-letter recovery/retry, provider-config changes, merchant
 * suspension) — see the doc above for the full reasoning per action.
 *
 * A single actor can never be both maker and checker on the same request
 * — enforced in approval.service.js#decideApprovalRequest regardless of
 * which role(s) that actor holds (an admin/super_admin who files a
 * request still cannot approve it themselves).
 */
export const APPROVAL_TYPE = Object.freeze({
  LEDGER_TRANSACTION_REVERSAL: 'ledger_transaction_reversal',
  PAYMENT_REVERSAL: 'payment_reversal',
  PAYMENT_REFUND: 'payment_refund',
  WALLET_FREEZE: 'wallet_freeze',
  WALLET_UNFREEZE: 'wallet_unfreeze',
  MERCHANT_REFUND_REQUEST_APPROVAL: 'merchant_refund_request_approval',
});

export const APPROVAL_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

/** Valid forward transitions — mirrors every other state-machine constant in this codebase (KYC_TRANSITIONS, WALLET_TRANSITIONS, etc.). */
export const APPROVAL_TRANSITIONS = Object.freeze({
  [APPROVAL_STATUS.PENDING]: [APPROVAL_STATUS.APPROVED, APPROVAL_STATUS.REJECTED, APPROVAL_STATUS.CANCELLED],
  [APPROVAL_STATUS.APPROVED]: [],
  [APPROVAL_STATUS.REJECTED]: [],
  [APPROVAL_STATUS.CANCELLED]: [],
});

export default { APPROVAL_TYPE, APPROVAL_STATUS, APPROVAL_TRANSITIONS };
