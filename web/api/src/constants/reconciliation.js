/**
 * Reconciliation (Module M11). Two kinds of imported statement
 * ("provider" = a payment-rail provider's own transaction statement, e.g.
 * mGurush/MoMo; "bank" = SSIPSS/correspondent-bank statement) are matched
 * against Beelapay's own internal ledger view of the same external
 * payments (Payment.providerRef / amountMinor / currency / updatedAt) —
 * never against the raw PostgreSQL ledger directly, since the ledger has
 * no concept of "the provider's own reference," only Payment (Mongoose)
 * does.
 */
export const RECONCILIATION_SOURCE = Object.freeze({
  PROVIDER_STATEMENT: 'provider_statement',
  BANK_STATEMENT: 'bank_statement',
});

export const RECONCILIATION_BATCH_STATUS = Object.freeze({
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
});

export const RECONCILIATION_RECORD_STATUS = Object.freeze({
  UNMATCHED: 'unmatched', // no candidate internal payment found at all — the "unmatched transaction queue"
  MATCHED: 'matched', // confidently linked to exactly one internal Payment
  EXCEPTION: 'exception', // a candidate was found but something about it doesn't add up (amount/currency mismatch on an otherwise-reference-matched row, or multiple ambiguous candidates) — needs investigation
  DUPLICATE: 'duplicate', // this exact statement row (provider + reference + amount) was already imported in an earlier batch
  RESOLVED: 'resolved', // an exception was investigated and closed out without a match (write-off, escalation, confirmed duplicate)
  IGNORED: 'ignored',
});

export const RECONCILIATION_MATCH_RULE = Object.freeze({
  EXACT_REFERENCE: 'exact_reference', // brief: "Reference matching" (+ amount + currency re-checked on the same row)
  AMOUNT_CURRENCY_DATE_TOLERANCE: 'amount_currency_date_tolerance', // brief: "Amount matching" + "Currency matching" + "Date tolerance", used when no reference match is available
  MANUAL: 'manual', // an investigator linked it by hand
});

export const RECONCILIATION_RESOLUTION_TYPE = Object.freeze({
  MANUAL_MATCH: 'manual_match',
  WRITE_OFF: 'write_off',
  DUPLICATE_IGNORED: 'duplicate_ignored',
  ESCALATED_TO_PROVIDER: 'escalated_to_provider',
});

/** How many calendar days apart two otherwise-matching amounts may be and still be considered the same transaction (brief: "Date tolerance"). Value-dating lag between Beelapay's own settlement timestamp and a provider/bank's own statement date is normal and expected, not an error. */
export const DEFAULT_DATE_TOLERANCE_DAYS = 2;

export default {
  RECONCILIATION_SOURCE,
  RECONCILIATION_BATCH_STATUS,
  RECONCILIATION_RECORD_STATUS,
  RECONCILIATION_MATCH_RULE,
  RECONCILIATION_RESOLUTION_TYPE,
  DEFAULT_DATE_TOLERANCE_DAYS,
};
