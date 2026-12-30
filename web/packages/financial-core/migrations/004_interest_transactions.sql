-- Interest paid into savings is its own transaction type, so customers can
-- tell it apart from money they added themselves.
BEGIN;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE transactions
  ADD CONSTRAINT transactions_type_check
  CHECK (type IN ('transfer', 'payment', 'payout', 'fx', 'fee', 'reversal', 'refund', 'adjustment', 'interest'));

COMMIT;
