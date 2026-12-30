-- Payments made before this version could update a second balance row, filed under
-- the wallet id with quote marks around it, and leave the real one unchanged. The
-- journal itself was always right. This moves those amounts onto the real wallet.

UPDATE wallet_balances w
SET ledger_minor_units    = w.ledger_minor_units + q.ledger_minor_units,
    available_minor_units = w.ledger_minor_units + q.ledger_minor_units - w.held_minor_units - q.held_minor_units,
    held_minor_units      = w.held_minor_units + q.held_minor_units,
    updated_at            = now()
FROM wallet_balances q
WHERE q.wallet_id = '"' || w.wallet_id || '"';

DELETE FROM wallet_balances q
USING wallet_balances w
WHERE q.wallet_id = '"' || w.wallet_id || '"';

UPDATE wallet_balances SET wallet_id = trim(BOTH '"' FROM wallet_id) WHERE wallet_id LIKE '"%"';
UPDATE ledger_accounts SET owner_id = trim(BOTH '"' FROM owner_id) WHERE owner_id LIKE '"%"';
UPDATE transactions SET initiated_by = trim(BOTH '"' FROM initiated_by) WHERE initiated_by LIKE '"%"';
