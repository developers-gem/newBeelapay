import {
  COMPLIANCE_SCREENING_STATUS,
  COMPLIANCE_LARGE_TRANSACTION_THRESHOLD_MINOR,
  COMPLIANCE_MOCK_WATCHLIST_FRAGMENTS,
} from '../../constants/payments.js';

/**
 * Sandbox compliance screening only (Module M07, functionality item 8).
 * Mirrors the KYC module's own explicit "sandbox only, never a live
 * vendor" instruction — this is two simple, deterministic, documented
 * rules, not a real sanctions/AML/transaction-monitoring engine:
 *
 *  1. Large-transaction review: amount at or above a configured
 *     per-currency threshold is routed to UNDER_REVIEW rather than
 *     auto-authorized (mirrors real AML "enhanced due diligence" triggers
 *     without implementing one).
 *  2. Mock watchlist: a beneficiary/memo containing one of a small,
 *     hard-coded set of obviously-fake test strings is routed to
 *     UNDER_REVIEW — exists purely so the "flagged → compliance review →
 *     decision" path is exercisable in a demo/test without any real
 *     screening data.
 *
 * Everything else screens CLEAR. A compliance/finance_operator role makes
 * the actual human decision for anything flagged (payment.service.js's
 * `decideComplianceReview`) — this function never auto-rejects.
 */
export function screenPayment({ amountMinor, currency, memo, beneficiaryLabel }) {
  const threshold = COMPLIANCE_LARGE_TRANSACTION_THRESHOLD_MINOR[currency];
  if (threshold && BigInt(amountMinor) >= threshold) {
    return {
      status: COMPLIANCE_SCREENING_STATUS.UNDER_REVIEW,
      reason: `Amount meets or exceeds the ${currency} large-transaction review threshold (sandbox rule)`,
    };
  }

  const haystack = `${memo || ''} ${beneficiaryLabel || ''}`.toUpperCase();
  const hit = COMPLIANCE_MOCK_WATCHLIST_FRAGMENTS.find((fragment) => haystack.includes(fragment));
  if (hit) {
    return {
      status: COMPLIANCE_SCREENING_STATUS.UNDER_REVIEW,
      reason: `Matched sandbox mock watchlist entry "${hit}"`,
    };
  }

  return { status: COMPLIANCE_SCREENING_STATUS.CLEAR, reason: null };
}

export default { screenPayment };
