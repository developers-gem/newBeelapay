-- Extends the ledger schema for the M04/M05 posting service: holds
-- (pre-ledger reservations that reduce available balance without an
-- immediate journal posting), a 'refund' transaction type (a refund is
-- structurally a compensating/reversal-style posting against an original
-- payment, per 04_Financial_Ledger_Design.md Section 6), and two columns
-- the application-layer posting service needs for attribution and
-- spending-limit enforcement (who initiated a posting against a shared
-- wallet, and small structured metadata for fee/FX breakdowns).

BEGIN;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE transactions
  ADD CONSTRAINT transactions_type_check
  CHECK (type IN ('transfer', 'payment', 'payout', 'fx', 'fee', 'reversal', 'refund', 'adjustment'));

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS initiated_by VARCHAR(64);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS metadata JSONB;

CREATE INDEX IF NOT EXISTS idx_transactions_reverses_transaction_id
  ON transactions (reverses_transaction_id);

-- A hold reserves part of a ledger account's balance (e.g. a merchant
-- payment authorization) without posting a journal entry yet — it only
-- reduces *available* balance (ledger balance minus active holds). Holds
-- are released (returned to available) or captured (turned into a real,
-- balanced posting referencing capture_transaction_id) — never mutated
-- in place once released/captured, mirroring journal_entries' append-only
-- discipline at the application layer.
CREATE TABLE IF NOT EXISTS holds (
  id                  BIGSERIAL PRIMARY KEY,
  ledger_account_id   BIGINT NOT NULL REFERENCES ledger_accounts(id),
  amount_minor_units  BIGINT NOT NULL CHECK (amount_minor_units > 0),
  currency            CHAR(3) NOT NULL,
  status              VARCHAR(16) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'released', 'captured', 'expired')),
  reason              VARCHAR(128),
  idempotency_key     VARCHAR(128) UNIQUE,
  capture_transaction_id UUID REFERENCES transactions(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at          TIMESTAMPTZ,
  resolved_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_holds_ledger_account_id_status
  ON holds (ledger_account_id, status);

COMMIT;
