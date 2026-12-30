-- Defense-in-depth integrity constraints for the ledger (per
-- 04_Financial_Ledger_Design.md Section 4 / TDR-001). These are a second
-- line of defense underneath the application-layer posting algorithm, not a
-- replacement for it.

BEGIN;

-- 1. Make journal_entries append-only at the database level: reject any
--    UPDATE or DELETE outright, regardless of which application role issues it.
CREATE OR REPLACE FUNCTION reject_journal_entry_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'journal_entries is append-only: % is not permitted (transaction_id=%)',
    TG_OP, OLD.transaction_id;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_entries_no_update ON journal_entries;
CREATE TRIGGER trg_journal_entries_no_update
  BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION reject_journal_entry_mutation();

-- 2. Balanced-books check: whenever a transaction's journal rows are
--    considered complete (application marks transactions.state = 'posted'),
--    verify debits = credits per currency for that transaction. Implemented
--    as a deferred trigger on transactions so the application can insert
--    journal_entries first, then flip the transaction to 'posted' within the
--    same database transaction; the check fires at commit time.
CREATE OR REPLACE FUNCTION check_transaction_balanced()
RETURNS TRIGGER AS $$
DECLARE
  imbalance RECORD;
BEGIN
  IF NEW.state = 'posted' AND (OLD.state IS DISTINCT FROM 'posted') THEN
    FOR imbalance IN
      SELECT currency,
             SUM(CASE WHEN direction = 'debit' THEN amount_minor_units ELSE 0 END) -
             SUM(CASE WHEN direction = 'credit' THEN amount_minor_units ELSE 0 END) AS diff
      FROM journal_entries
      WHERE transaction_id = NEW.id
      GROUP BY currency
      HAVING SUM(CASE WHEN direction = 'debit' THEN amount_minor_units ELSE 0 END) <>
             SUM(CASE WHEN direction = 'credit' THEN amount_minor_units ELSE 0 END)
    LOOP
      RAISE EXCEPTION 'Unbalanced journal for transaction % in currency %: diff=%',
        NEW.id, imbalance.currency, imbalance.diff;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_transactions_balanced_check ON transactions;
CREATE CONSTRAINT TRIGGER trg_transactions_balanced_check
  AFTER UPDATE ON transactions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_transaction_balanced();

COMMIT;
