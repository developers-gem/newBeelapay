# Financial Ledger Design
## Beelapay South Sudan MVP — Phase 1

**Dependency notice:** this document assumes TDR-001's recommendation (PostgreSQL for the ledger, MongoDB for operational data) is approved. No part of this design should be implemented until that sign-off happens.

---

## 1. Design goals (non-negotiable, from the Technical Scope and brief)

- The ledger is the sole, authoritative financial source of truth.
- Double-entry: every transaction posts balanced debit/credit journal rows.
- Immutability: journal rows are never updated or deleted; corrections are new, compensating rows.
- Idempotency: every posting command is safe to retry.
- Atomicity: a transaction's full set of journal rows (and nothing less) commits, or none do.
- Auditability: every posting is traceable to an actor, a correlation ID, and a timestamp.

## 2. Chart of accounts (illustrative structure, not real account numbers)

| Account type | Examples |
|---|---|
| Customer liability | `WALLET:<customerId>:<currency>` — Beelapay owes the customer this balance |
| Merchant liability | `MERCHANT_SETTLEMENT:<merchantId>:<currency>` |
| Provider/rail suspense | `SUSPENSE:BANK_PAYOUT`, `SUSPENSE:BANK_FUNDING` — holds funds mid-flight to/from external rails |
| Fee revenue | `REVENUE:FEES:<feeType>` |
| Interest paid on savings | `EXPENSE:SAVINGS_INTEREST` |
| FX gain/loss | `FX:GAIN`, `FX:LOSS` |
| Internal clearing | `CLEARING:MERCHANT_FEE`, `CLEARING:FX_SPREAD` |

## 3. Canonical posting pattern — example: Beelapay-to-Beelapay internal transfer with no FX

```
Transaction: transfer, amount = 1,000 SSP, sender = A, recipient = B

Journal rows (single DB transaction, all-or-nothing):
  1. DEBIT  WALLET:A:SSP        1,000
  2. CREDIT WALLET:B:SSP        1,000
```

## 4. Example — cross-currency transfer with FX and fee

```
Transaction: transfer, 100 USD (A) -> SSP (B), fee = 2 USD, mock rate = 1 USD : 1,300 SSP

  1. DEBIT  WALLET:A:USD                 102.00
  2. CREDIT CLEARING:FX_SPREAD:USD         2.00   (fee leg)
  3. DEBIT  SUSPENSE:FX_CONVERSION:USD   100.00
  4. CREDIT FX:GAIN/LOSS (plug as needed)   —
  5. CREDIT WALLET:B:SSP             130,000.00   (100 USD * 1,300, mock rate)
```

All five rows are written in one PostgreSQL transaction against the `journal_entries` table; the posting service rejects the whole batch if the debit/credit sums per currency leg do not balance (checked in application code before commit, and re-verified by the database trigger described in the architecture document).

## 5. Idempotency protocol

1. Caller supplies `Idempotency-Key` (a client-generated UUID) with every posting request.
2. Ledger Posting Service looks up the key in `idempotency_keys`.
   - **Not found:** proceed, insert the key row atomically with the transaction row (same DB transaction), execute posting, store the response snapshot.
   - **Found, same request hash:** return the stored response snapshot — no re-posting.
   - **Found, different request hash:** reject with a conflict error — this indicates a client bug (key reuse for a different request) and must never silently post twice.
3. Provider callbacks (e.g. a bank confirming a payout) use the same mechanism keyed on the provider's own event id, in addition to the business transaction's idempotency key.

## 6. Reversal / compensation pattern

No destructive updates, ever. A reversal of the Section 3 example:

```
Original: DEBIT WALLET:A:SSP 1,000 / CREDIT WALLET:B:SSP 1,000
Reversal: DEBIT WALLET:B:SSP 1,000 / CREDIT WALLET:A:SSP 1,000
          (new transaction, type=reversal, references original transaction_id)
```

The original rows remain untouched and queryable; the net effect is visible, and both the original and the reversal appear in any audit trail or statement.

## 7. Balance derivation and read path

- `wallet_balances` (PostgreSQL) is maintained by the Ledger Posting Service as journal rows are posted — not recomputed from scratch on every read, but kept consistent within the same DB transaction as the posting.
- Any balance read that gates a money-moving decision (e.g. "does this wallet have sufficient available balance to authorize this payment?") reads `wallet_balances` directly from PostgreSQL — never from the MongoDB projection, which is for display/read-model purposes only and may lag by the outbox event's propagation delay.
- A nightly (and on-demand) reconciliation job recomputes `wallet_balances` from the full `journal_entries` history and compares against the live table, to catch any drift — required before production launch per the Milestone Plan's non-negotiable gates.

## 8. Reconciliation hook

Every successful posting emits a `ledger.posted` event (transaction id, journal row ids, account ids, amounts, correlation id) to the outbox/event stream. Two consumers matter for Phase 1:

1. **MongoDB projection updater** — refreshes the `wallets` collection's cached balance fields for fast reads in the UI.
2. **Reconciliation service** — appends the event to the day's reconciliation batch for matching against (mock, then real) bank/provider statements.

## 9. What is explicitly NOT designed here (because it would require fabricated data)

- Real fee schedules and real FX spread values — represented as configurable, non-zero placeholders in the Country Configuration Engine, not as asserted production figures.
- Real settlement account numbers with SSIPSS or any bank — represented as `SUSPENSE:*` placeholder accounts until real banking relationships are established.
- Real regulatory reporting field mappings — the `auditEvents`/ledger schema is built to be exportable, but the specific regulator export format for South Sudan is not asserted here.

## 10. Testing requirements tied to this design (from the Technical Scope's NFR table)

- 100% balanced journal entries — automated test asserts sum(debits) = sum(credits) per transaction across the full test suite, not just happy-path cases.
- 100% idempotency coverage on money-moving commands and callbacks — contract tests replay the same request/callback and assert no duplicate posting.
- p95 ≤ 2 seconds for successful internal wallet transfers under normal load (stated NFR target) — load-tested before the M3 launch gate.
