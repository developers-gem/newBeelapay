-- Beelapay ledger schema — PostgreSQL
-- Per TDR-001: PostgreSQL is authoritative for the financial ledger.
-- This migration creates STRUCTURE ONLY. No posting logic/stored procedures
-- that implement business rules beyond basic integrity constraints are
-- included here — the Ledger Posting Service (application layer) owns the
-- posting algorithm described in 04_Financial_Ledger_Design.md, and is not
-- implemented in this foundations phase.

BEGIN;

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id              BIGSERIAL PRIMARY KEY,
  code            VARCHAR(128) NOT NULL UNIQUE,
  type            VARCHAR(32)  NOT NULL CHECK (type IN ('asset', 'liability', 'revenue', 'expense', 'equity')),
  currency        CHAR(3)      NOT NULL,
  owner_type      VARCHAR(32)  NOT NULL CHECK (owner_type IN ('customer', 'merchant', 'internal')),
  owner_id        VARCHAR(64),
  status          VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type             VARCHAR(32)  NOT NULL CHECK (type IN ('transfer', 'payment', 'payout', 'fx', 'fee', 'reversal')),
  state            VARCHAR(16)  NOT NULL DEFAULT 'initiated'
                     CHECK (state IN ('initiated', 'authorized', 'posted', 'settled', 'failed', 'reversed', 'refunded', 'disputed')),
  idempotency_key  VARCHAR(128) NOT NULL UNIQUE,
  correlation_id   VARCHAR(128) NOT NULL,
  external_reference VARCHAR(128),
  reverses_transaction_id UUID REFERENCES transactions(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  posted_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_transactions_correlation_id ON transactions (correlation_id);

CREATE TABLE IF NOT EXISTS journal_entries (
  id                BIGSERIAL PRIMARY KEY,
  transaction_id    UUID NOT NULL REFERENCES transactions(id),
  ledger_account_id BIGINT NOT NULL REFERENCES ledger_accounts(id),
  direction         VARCHAR(6) NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_minor_units BIGINT NOT NULL CHECK (amount_minor_units > 0),
  currency          CHAR(3) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
  -- Immutability is enforced at the application layer (no UPDATE/DELETE API)
  -- and reinforced by a trigger in 002_immutability_and_balance_trigger.sql
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_transaction_id ON journal_entries (transaction_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_ledger_account_id ON journal_entries (ledger_account_id);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key             VARCHAR(128) PRIMARY KEY,
  transaction_id  UUID REFERENCES transactions(id),
  request_hash    VARCHAR(128) NOT NULL,
  response_snapshot JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Derived/cached projection — rebuildable at any time from journal_entries.
CREATE TABLE IF NOT EXISTS wallet_balances (
  wallet_id             VARCHAR(64) PRIMARY KEY,
  available_minor_units BIGINT NOT NULL DEFAULT 0,
  pending_minor_units   BIGINT NOT NULL DEFAULT 0,
  held_minor_units      BIGINT NOT NULL DEFAULT 0,
  ledger_minor_units    BIGINT NOT NULL DEFAULT 0,
  currency              CHAR(3) NOT NULL,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
