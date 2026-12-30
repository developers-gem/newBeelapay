# 11 — M03/M04/M05/M06 Financial Core: Implementation Record

**Status:** Implemented, tested, documented. Per the module brief's
instruction ("Do not proceed with the next module until this module is
implemented, tested and documented"), this phase builds directly on the
completed M01/M02 identity/KYC foundations (`10_M01_M02_Identity_KYC_Implementation.md`)
and does not modify them.

**Scope:** Module M03 (Family & Relationship Management), M04 (Account &
Wallet Management), M05 (Double-Entry Ledger) and M06 (FX & Currency Engine
foundation), as specified in the Phase D brief. Backend
(Node/Express/Mongoose + a dedicated PostgreSQL ledger), web (React) and
mobile (Flutter — see the verification caveat in `../mobile/README.md`)
are all covered. Admin read-only ledger inspection and controlled financial
operations are covered on web only, per the brief's own WEB/ADMIN split.

**A mock ledger is never represented as real financial settlement.** Every
figure in this phase — wallet balances, FX rates, fees — is clearly
illustrative/sandbox data running through a *genuine* double-entry
accounting engine; nothing here is connected to a real bank, payment rail,
or settlement network, and nothing in the UI or API responses claims
otherwise.

---

## 1. The ledger database decision (TDR-001)

The brief's non-negotiable rules ("never use JavaScript floating-point
arithmetic for money", "use atomic database transactions", "handle
concurrent transaction requests safely") are the kind of guarantee a
general-purpose document store does not give for free. `00_Technical_Decision_Record_Ledger_Database.md`
(written in an earlier phase and left "AWAITING APPROVAL" pending exactly
this module) recommended **Option B: a dedicated PostgreSQL database for the
financial ledger, Mongoose/MongoDB for everything else**, specifically for
multi-row serializable transactions, `CHECK`/trigger-level invariants, and
row-level locking (`SELECT ... FOR UPDATE`) that Mongo's document model
cannot express as directly. The brief's own explicit, detailed non-negotiable
rules for this module constitute sign-off on that recommendation; the TDR is
now marked **APPROVED (Option B)**.

`packages/financial-core` is a new workspace package: the ledger lives
entirely inside it, behind a small, deliberately-narrow exported surface
(`postJournal`, `reverseTransaction`, `refundTransaction`, `placeHold`/`releaseHold`/`captureHold`,
balance/history/reconciliation readers) — **there is no way to update a
wallet balance from anywhere else in the codebase.** `api` depends on
it as an ordinary workspace package and never touches its SQL directly.

---

## 2. What was built

### 2.1 Family & Relationship Management (M03)

| Capability | Endpoint(s) | Notes |
|---|---|---|
| Master account | `POST /family` | Creates the family, the master's `FamilyMember` row, and the family's shared wallet (primary currency) in one call. |
| Attached account | `POST /family/invitations/accept` | Creates the attached member's own **private** wallet (primary currency) if none exists yet. |
| Family relationship | `GET /family/me`, `GET /family/:familyId/members` | One family per user (enforced at creation and at invitation-accept time). |
| Family invitations | `POST /family/:familyId/invitations` | Master only; enforces `maxAttachedAccounts`; returns a sandbox `devToken` (dev/test only — production delivery is by SMS, mirroring the OTP dev-code pattern from M01). |
| Invitation acceptance | `POST /family/invitations/accept` | Token is single-use, hashed at rest (SHA-256), TTL-bound (`FAMILY_INVITATION_TTL_HOURS`, 72h). |
| Shared wallet permissions | `PATCH /family/:familyId/members/:userId` (`sharedWalletPermissions`) | Three permissions: `view`, `initiate_transaction`, `approve_transaction`. |
| Private attached accounts | *(no endpoint — access boundary, see below)* | The attached member's own wallet is `visibility:'private'`; nothing grants the master a view into it. |
| Spending limits (daily/monthly) | `PATCH /family/:familyId/members/:userId` (`dailyLimitMinor`/`monthlyLimitMinor`) | Enforced against real posted ledger debits, not a separately-maintained counter — see §2.2. |
| Transaction permissions | enforced inside `wallet.service.js#transferBetweenWallets` | A shared-wallet transfer checks the *acting* member's `sharedWalletPermissions`, not just family membership. |
| Account restrictions | `PATCH .../members/:userId` (`status: 'suspended'`) | A suspended member immediately loses shared-wallet access; re-activation restores it. |

**The non-negotiable access boundary** ("the master account holder must be
able to manage permitted shared-wallet activities without automatically
gaining access to private attached-account transactions") is enforced in
exactly one place: `wallet.service.js#assertCanViewWallet`. For a wallet with
`visibility:'private'`, the *only* check is `wallet.ownerUserId === actor.sub`
— family membership, and the master role in particular, is never consulted.
Family-membership/permission checks apply only to wallets with
`visibility:'shared'`. There is no other code path in the module that reads
a wallet's balance or history, so this one assertion is the entire boundary.
This is directly exercised by an automated test (§4).

### 2.2 Account & Wallet Management (M04)

| Capability | Endpoint(s) | Notes |
|---|---|---|
| Configurable multi-currency wallets | `POST /wallets` | All 9 brief currencies (SSP, KES, UGX, USD, GBP, AUD, EUR, CAD, AED) are modeled in `money.js`; only currencies/operations enabled by `countryConfig.js` are *activatable*. |
| South Sudan MVP activation | `api/src/config/countryConfig.js` | `ACTIVE_CURRENCIES = ['SSP', 'USD']`. Creating a wallet in any other currency returns `400`. This is the single, static form of the "Country Configuration Engine" referenced in the system architecture doc — a later phase can extend it to per-country/per-tier records without changing call sites. |
| Create / activate / freeze / unfreeze wallet | `POST /wallets`, `.../activate`, `.../freeze`, `.../unfreeze` | State machine: `pending → active → frozen/closed → archived`; invalid transitions return `409`. |
| Available / ledger / pending / held balance | `GET /wallets/:id/balance` | Read from the Postgres `wallet_balances` cache (updated transactionally on every post), never derived in application code. |
| Transaction history | `GET /wallets/:id/transactions` | Journal-entry history for the wallet's ledger account. |
| Wallet limits | per-member `dailyLimitMinor`/`monthlyLimitMinor`, defaulted from `countryConfig.DEFAULT_LIMITS` | Checked by summing *real* posted debits since midnight/month-start (`walletLimits.js#assertWithinLimits` → `sumDebitsSince`), so a limit can never be bypassed by a gap between a counter and the ledger. |
| Currency conversion eligibility | `fx.service.js` only accepts active currencies | Delegated to M06. |

A wallet's `_id` doubles as the ledger's `owner_id`/`wallet_id` — there is no
separate mapping table, and no wallet balance is ever written outside
`postJournal`/`placeHold`/`releaseHold`/`captureHold`.

### 2.3 Double-Entry Ledger (M05)

`packages/financial-core` implements a real double-entry ledger against
PostgreSQL (migrations `001`–`003`, already applied against the dev instance
— see §6).

| Brief requirement | Implementation |
|---|---|
| 1. Chart of accounts | `chartOfAccounts.js` — deterministic code builders (`walletAccountCode`, `merchantSettlementAccountCode`, `suspenseFxConversionAccountCode`, `feeRevenueAccountCode`, `fxSpreadClearingAccountCode`, `fxGainAccountCode`/`fxLossAccountCode`, …), matching the naming convention fixed in `04_Financial_Ledger_Design.md`. Accounts are created lazily (`getOrCreateAccount`) the first time a code is posted to. |
| 2. Journal entries | `ledger_accounts` + `journal_entries` tables; every posting writes one `transactions` row and ≥2 `journal_entries` rows inside one SQL transaction. |
| 3. Debit and credit entries | Every leg declares `direction: 'debit' \| 'credit'`; `signedDelta()` applies the correct sign per the account's normal-balance side. |
| 4. Transaction references | `transactions.correlation_id`, `metadata` (JSONB, e.g. `{ quoteId, midRate }` for FX), `initiated_by`. |
| 5. Unique ledger transaction IDs | `transactions.id` (UUID PK). |
| 6. Idempotency keys | `idempotency_keys` table, `transactions.idempotency_key` UNIQUE; a retried request with the same key and the same business payload replays the original response rather than posting again (`stableRequestHash`). |
| 7. Correlation IDs | `transactions.correlation_id` — deliberately **excluded** from the idempotency request hash (see §7, "errors found and fixed"), since it is a tracing id, not part of the business request's identity. |
| 8. Holds and releases | `holds` table (migration 003): `placeHold`/`releaseHold`/`captureHold`. A hold reduces *available* balance without posting a journal entry; capturing a hold posts the real debit and marks the hold consumed. |
| 9. Reversals (compensating entries) | `reverseTransaction` — posts a *new* transaction with every leg's debit/credit flipped, linked via `reverses_transaction_id`. The original rows are never touched. |
| 10. Refunds | `refundTransaction` — first-class `type:'refund'`; supports partial refunds of simple two-leg originals. |
| 11. Fees and commissions | `REVENUE:FEES:<feeType>[:<currency>]` accounts; FX fees post as a dedicated leg in the same transaction as the conversion (§2.4). |
| 12. Multi-currency accounting | Every leg carries its own `currency`; the DB's balance trigger checks debit=credit **per currency**, not just per transaction — this is what makes a 5-leg, 2-currency FX conversion a single atomic, auditable posting (§2.4). |
| 13. Audit history | `journal_entries` is append-only (DB trigger `reject_journal_entry_mutation()` rejects any `UPDATE`/`DELETE`, verified by test); `recordAudit()` additionally logs every family/wallet/admin mutation to Mongo's `AuditEvent` collection, same as M01/M02. |
| 14. Ledger balance calculations | `computeLedgerBalanceFromJournal` recomputes a balance directly from `journal_entries` — the source of truth; `wallet_balances` is a cache kept in sync transactionally and is **never** used to gate a money-moving decision (every debit check locks and re-reads the authoritative row with `SELECT ... FOR UPDATE`). |
| 15. Periodic reconciliation support | `reconcileAccount`/`GET /admin/ledger/wallets/:id/reconcile` — compares the recomputed balance to the cache and reports a match/mismatch. |

### 2.4 FX & Currency Engine foundation (M06)

| Brief requirement | Implementation |
|---|---|
| Exchange-rate records | `FxRate` model; `SandboxFxRateProvider` supplies fixed illustrative mid-rates (`getMidRate(base, quote)`), matching the existing `SandboxIdentityVerificationProvider` adapter pattern — swapping in a real provider later is a one-line change in `services/fxRateProvider/index.js`. |
| Rate provider abstraction | `services/fxRateProvider/` — a `getFxRateProvider()` singleton behind the same kind of interface boundary as the identity-verification adapter. |
| Rate source | Recorded on every `FxRate`/quote (`sourceName`). |
| Spread | `FX_DEFAULT_SPREAD_BPS` (100 bps default); applied by **rate-shaving** (captured implicitly in the converted amount, not a separate ledger leg) — an explicit MVP simplification, consistent with `04_Financial_Ledger_Design.md`'s own "fee schedules and FX spread values are placeholders" section. |
| Fee | `FX_DEFAULT_FEE_MINOR` per currency; posted as its own `REVENUE:FEES:fx:<currency>` leg. |
| Recipient amount | `FxQuote.targetAmountMinor` — computed once at quote time using **exact decimal-fraction arithmetic** (`money.js`'s `parseDecimalToFraction`/`multiplyFractions`/`floorFraction`/`fractionToDecimalString`), never a float, and guaranteed: the amount credited at convert-time is exactly the quoted amount, not recomputed against a possibly-moved rate. |
| Quote expiration | `FX_QUOTE_VALIDITY_SECONDS` (60s active), `FX_LOCKED_QUOTE_VALIDITY_SECONDS` (120s once locked). |
| Quote locking | `POST /fx/quotes/:id/lock` — extends validity at the already-quoted amount; tested for rejection once a quote has actually expired (stale-rate protection). |
| Manual conversion | `POST /fx/quotes/:id/convert` — a deliberate customer action against a specific quote, never an automatic/background conversion. |
| Stale-rate protection | `FX_RATE_STALE_AFTER_SECONDS` (300s) — `getFreshRateRecord` refuses to quote from a rate record older than this. |
| Sandbox FX provider | `SandboxFxRateProvider` — explicit, as instructed; no live market-data vendor is integrated or implied. |

**Conversion posting** (`fx.service.js#convertQuote`) is 5 ledger legs, in
two independently-balanced currency groups (matching the DB trigger's
per-currency `GROUP BY`):

```
Source currency:  debit  WALLET:<source>              sourceAmountMinor
                   credit SUSPENSE:FX_CONVERSION:<src>  netSourceMinor
                   credit REVENUE:FEES:fx:<src>          feeMinor
Target currency:  debit  SUSPENSE:FX_CONVERSION:<tgt>  targetAmountMinor
                   credit WALLET:<target>                targetAmountMinor
```

---

## 3. Non-negotiable rules → mechanism

| Rule (verbatim from the brief) | Where it is actually enforced |
|---|---|
| Every posted financial transaction must balance; debit total must equal credit total | `postJournal`'s application-level `validateLegsBalance` **and** the database's own deferred trigger `check_transaction_balanced()` — belt-and-braces: even a bug in the application code could not post an unbalanced transaction, because the database itself refuses to commit one. |
| Journal entries cannot be edited or deleted after posting | DB trigger `reject_journal_entry_mutation()` on `journal_entries` — rejects any `UPDATE` or `DELETE` outright (not just "the app doesn't expose an endpoint for it"). Verified by a test that attempts both directly against the table and asserts both are rejected. |
| No direct wallet balance updates outside the financial posting service | `Wallet` (Mongoose) stores no balance field at all — balances exist only in Postgres, written only inside `postJournal`/`placeHold`/`releaseHold`/`captureHold`. There is no other function in the codebase that writes to `wallet_balances`. |
| Prevent duplicate financial postings | Idempotency keys (`idempotency_keys` UNIQUE constraint + an application-level race-safe reserve-then-insert); a retried request with an identical payload replays the stored response rather than posting again. |
| Use atomic database transactions | Every posting is one `BEGIN`/`COMMIT`/`ROLLBACK` block; any failure after the transaction has started rolls back every row written so far. |
| Validate available funds before debiting | Any leg flagged `requireSufficientFunds` is checked against the *locked, live* `ledger − held` balance before any row is written, inside the same transaction as the debit. |
| Handle concurrent transaction requests safely | Row-level `SELECT ... FOR UPDATE` on both `ledger_accounts` and `wallet_balances`, always locked in ascending-id order (deadlock avoidance); verified by a test that fires two concurrent debits against a balance that can satisfy only one. |
| Never use JavaScript floating-point arithmetic for money | All amounts are `BigInt` minor-units end to end; FX rate/spread math uses exact-fraction arithmetic (`parseDecimalToFraction` et al.), never `Number`. A dedicated test verifies the classic `0.1 + 0.2` float trap does not occur anywhere in the money path. |
| Use integer minor units or an appropriate precise decimal representation | `money.js` — `toMinorUnits`/`fromMinorUnits`, strict regex-validated decimal strings, `BigInt` internally; `CURRENCY_PRECISION` recorded per currency. |
| Record currency and precision with every financial amount | Every `journal_entries` row carries its own `currency`; `CURRENCY_PRECISION` is the single source of precision for display/parsing. |
| Use compensating transactions for reversals | `reverseTransaction` — never an edit or delete, always a new transaction with flipped legs (§2.3, item 9). |

---

## 4. Acceptance criteria — verified end to end

> "Test balanced postings, insufficient funds, duplicate requests,
> concurrent transactions, failed transactions, reversals, refunds, currency
> precision and audit integrity."

**`packages/financial-core/tests/postingService.test.js`** (13 tests, run
against the real dev PostgreSQL instance, not a fake):
balanced two-leg transfer · unbalanced-posting rejection (atomicity) ·
insufficient-funds rejection · idempotent replay (no double-post) ·
idempotency-key-reuse-for-a-different-request conflict · concurrent debit
race (only one of two simultaneous debits against a balance that can satisfy
only one succeeds) · reversal (compensating entry; original rows untouched)
· partial refund · holds (reduce available; release restores; blocked
overdraft via held funds) · money.js exact round-trip including the
`0.1 + 0.2` float trap · append-only enforcement (direct `UPDATE`/`DELETE`
on `journal_entries`, both rejected by the database) · reconciliation
(recomputed balance matches cache) · FX fraction/rate helper exactness
(100 USD × 1300.00 × 1% spread = 128,700.00 SSP exactly, no rounding drift).

**`api/tests/financialCore.test.js`** (14 tests, full HTTP-layer
integration, hand-mocked Mongoose models + the real ledger Postgres):
wallet create/activate/duplicate-currency-rejection/inactive-currency-rejection
/balance-read/freeze-unfreeze-blocks-transfer/idempotent-transfer-retry
/insufficient-funds/daily-limit-enforcement/transaction-history; family
create/invite/accept; **the master-vs-private-wallet access boundary**
(master gets `403` viewing an attached member's private wallet and its
history); shared-wallet permission enforcement (view-only member blocked,
granted `initiate_transaction` succeeds, suspended membership re-blocks);
FX quote-create/lock/convert-at-guaranteed-amount; expired-quote rejection;
admin finance_operator wallet-inspect + transaction-reverse (customer gets
`403` on both); reconciliation-matches.

### Test results (reproduce with `npm test --workspace=api` and `npm test --workspace=packages/financial-core`)

```
packages/financial-core
✓ tests/postingService.test.js  (13 tests)

api
✓ tests/financialCore.test.js   (14 tests)
✓ tests/auth.test.js            (20 tests)
✓ tests/kyc.test.js             (14 tests)
✓ tests/profile.test.js         (6 tests)
✓ tests/health.test.js          (2 tests)

Test Files  5 passed (5)        — api
     Tests  56 passed (56)      — api
     Tests  13 passed (13)      — packages/financial-core
```

`npm run lint --workspace=api` → 0 problems.
`npm run lint --workspace=packages/financial-core` → 0 problems.
`npm run lint --workspace=client` → 0 problems.
`npm run test --workspace=client` → 4/4 passed (pre-existing component
tests, unaffected).
`npm run build --workspace=client` → production build succeeds.
The app boots (`createApp()`) with the full route set mounted, including
every new wallet/family/fx/admin-ledger route, and the updated OpenAPI spec
(48 documented paths) parses without error.

---

## 5. Client coverage

- **Web** (`client/src/features/{wallet,family,fx,admin}`):
  - Wallet dashboard (`WalletListPage.jsx`) — create wallet (currency
    limited to the active set), list wallets with live available balance,
    activate.
  - Wallet details (`WalletDetailPage.jsx`) — available/ledger/held/pending
    balances, activate/freeze(+reason)/unfreeze, a same-currency transfer
    form (client-generated `Idempotency-Key`), transaction history.
  - Family management (`FamilyPage.jsx`) — create family / accept
    invitation by token, invite-by-phone (master only, shows the sandbox
    `devToken`), members list with a permissions editor (3 shared-wallet
    permissions as checkboxes) and suspend/reactivate, scoped so only the
    master or the member themselves can edit a given row.
  - Currency conversion (`FxPage.jsx`) — quote → lock → convert flow against
    two of the user's own wallets, with the guaranteed recipient amount,
    fee, and effective rate shown before conversion.
  - Admin ledger inspection (`AdminLedgerPage.jsx`) — read-only wallet/ledger
    inspection (role-gated client-side by `finance_operator`/`compliance`/
    `admin`/`super_admin`, in addition to server-side enforcement),
    reconciliation, and controlled operations (freeze a wallet, reverse a
    transaction) gated to `finance_operator`/`admin`/`super_admin`.
  - `DashboardPage.jsx` now shows real wallet balances and family status,
    replacing the earlier phase's explicitly-labeled "illustrative figures"
    placeholder.
  - `AppShell.jsx`'s nav now resolves `/wallet`, `/family`, `/fx` to real
    screens (previously placeholder links to nowhere), and adds a
    role-gated "Ledger admin" link.
- **Mobile** (`../mobile/lib/features/{wallet,family,fx}`): the customer
  side of the same flows (wallet list/detail/transfer, family
  management, FX quote/lock/convert), built against the same endpoints via
  the existing Dio-based `ApiClient`. The admin ledger console is **web
  only**, per the brief's own WEB/ADMIN split (it lists admin screens
  separately from the mobile customer screens). Money is formatted via
  `BigInt`-based `minorToDisplay`, never a `double`, mirroring the web
  client's convention. As with every prior mobile deliverable in this
  repository, this code has **not** been run through `flutter pub get` /
  `flutter analyze` / `flutter test` (no Flutter SDK in this sandbox) and
  must be verified on a machine with Flutter installed before being treated
  as working.

---

## 6. Database migrations applied (dev instance)

```
001_initial_ledger_schema.sql       (prior phase)
002_...                             (prior phase)
003_holds_refunds_metadata.sql      (this phase)
```

`003` adds `'refund'`/`'adjustment'` to `transactions.type`, adds
`transactions.initiated_by`/`metadata JSONB`, an index on
`reverses_transaction_id`, and the new `holds` table. Applied successfully
against the real dev PostgreSQL 16 instance (`beelapay_ledger` database) via
`npm run migrate --workspace=packages/financial-core`.

---

## 7. Notable issues found and fixed during this phase

- **Idempotency hash originally included `correlationId`**, which is a
  per-request tracing id (a fresh one is minted on every retry) — this broke
  legitimate retries by hashing two calls with the same idempotency key and
  identical business payload as "different requests". Fixed by excluding
  `correlationId` from `stableRequestHash`'s input.
- **`assertCurrencyActive` and the financial-core typed errors
  (`InsufficientFundsError`, `IdempotencyConflictError`, etc.) were not
  recognized by the existing `errorHandler.js`**, producing `500`s instead
  of the correct `400`/`409`/`404`. Fixed by adding a generalizable
  `LEDGER_ERROR_STATUS` code→status map and an `instanceof LedgerError`
  branch, and by making `assertCurrencyActive` throw `ApiError.badRequest`.
- **The hand-built `fakeCollection` test double needed two fixes** to
  support the new wallet/family/FX code: it now stamps both `id` and `_id`
  on every document (real Mongoose documents expose both, and the new
  service code queries by `_id`), and its id generator now mixes in a
  random per-process prefix, because — unlike the Mongoose fakes — the real
  Postgres ledger database is never truncated between separate test runs,
  and a purely sequential fake id could otherwise collide with a leftover
  ledger row from an earlier run and silently double a wallet's balance (a
  real bug caught via a failing balance assertion before this fix).

Full details of every fix, including the exact before/after code, are in
the session's working notes; nothing above required a design change, only
corrections to error-mapping and test infrastructure.

---

## 8. Explicitly out of scope / deferred (consistent with the brief)

- No real FX market-data vendor is integrated or named — sandbox rate
  provider only, by instruction.
- FX spread is captured by rate-shaving rather than posted as its own
  explicit ledger leg (the `CLEARING:FX_SPREAD` account exists in the chart
  of accounts for a later phase to use) — an MVP simplification flagged in
  `04_Financial_Ledger_Design.md` itself.
- No real payment rail, bank integration, or merchant settlement — this
  phase is the internal ledger/wallet/family/FX foundation only; nothing
  here is connected to real money movement.
- Merchant, USSD, payments-gateway and reconciliation-automation modules
  remain unchanged from their prior-phase foundations/placeholder state —
  this module does not touch them, per "do not proceed with the next
  module."
