# 12 — M07 Payment Orchestration: Implementation Record

**Status:** Implemented, tested, documented. Per the module brief's
instruction ("Do not proceed with the next module until this module is
implemented, tested and documented"), this phase builds directly on the
completed M01-M06 foundations (`10_M01_M02_Identity_KYC_Implementation.md`,
`11_M03-M06_Financial_Core_Implementation.md`) and does not modify them,
except for one narrow addition to `packages/financial-core/src/chartOfAccounts.js`
(a new `SUSPENSE:MOBILE_MONEY_PAYOUT:<currency>` account-code builder — the
chart of accounts already matched `SUSPENSE:` as an asset account, so no
other financial-core change was needed).

**Scope:** Module M07 (Payment Orchestration & Transaction Processing), as
specified in the Phase E brief: Beelapay-to-Beelapay transfers, wallet-to-
wallet transfers, beneficiary management, payment initiation/confirmation,
PIN verification, transaction limits, compliance screening, authorization,
execution, status tracking, receipts, failed-transaction handling, refunds
and reversals, and transaction notifications. Backend (Node/Express/Mongoose
+ the existing PostgreSQL ledger), web (React) and mobile (Flutter — see the
verification caveat in `../mobile/README.md`) are all covered. The
integration monitoring dashboard is web-only, mirroring the M03-M06 phase's
own "admin console is web-only" scope decision.

**Nothing here is connected to a real bank, SSIPSS, MoMo or mGurush
endpoint.** Every provider is an explicit, configurable **mock** adapter
(`PROVIDER_SIMULATION_MODE`), per the brief's own instruction ("Do not
connect to production financial rails without client-approved credentials,
certification and regulatory readiness"). A mock provider's output is never
represented to the customer as a real settlement confirmation from an actual
bank or mobile-money network.

---

## 1. The payment lifecycle: two layers, deliberately kept apart

The brief's lifecycle (`INITIATED → VALIDATED → AUTHORIZED → PROCESSING →
POSTED → SETTLED`, plus `PENDING`/`FAILED`/`REVERSED`/`REFUNDED`/`REJECTED`/
`UNDER_REVIEW`) is richer than the Postgres ledger's own `transactions.state`
enum, which migration `001` fixes at the database level
(`initiated/authorized/posted/settled/failed/reversed/refunded/disputed`) and
which financial-core has no reason to ever change — it has no concept of a
"payment" at all, only of balanced postings.

Rather than touch that approved, migration-gated enum, the brief's full
lifecycle lives entirely in a new Mongo-side concept: **`Payment`**
(`api/src/models/payment.model.js`) — the customer-facing envelope
*around* one money movement. A `Payment` document is a superset layered on
top of the ledger, not a replacement for it: every financial movement it
causes still goes through `@beelapay/financial-core`'s narrow, unchanged
exported surface (`postJournal`/`placeHold`/`releaseHold`/`captureHold`/
`reverseTransaction`/`refundTransaction`) — the brief's **non-negotiable**
"External providers must never directly modify wallet balances. All
financial movements must pass through the approved ledger posting workflow."
holds exactly as before; M07 adds an orchestration layer in front of it, it
does not create a second way to move money.

`api/src/constants/payments.js#PAYMENT_TRANSITIONS` is the single
adjacency map every transition is checked against
(`payment.service.js#assertTransition`/`applyTransition` — the *only* place
`payment.status` is ever assigned), mirroring the exact pattern already
established by `KYC_TRANSITIONS`/`WALLET_TRANSITIONS` in earlier phases. An
internal-rail payment (`wallet_transfer`/`p2p_transfer` between Beelapay
wallets) settles **instantly** (`POSTED`→`SETTLED` applied back-to-back,
since there is nothing asynchronous to wait for); an external-rail payment
(`external_payout`, via a provider adapter) stays `PROCESSING` until a
provider callback — real or mock-self-delivered — resolves it, or until an
operator manually recovers it.

---

## 2. What was built

### 2.1 Beneficiary management

| Capability | Endpoint(s) | Notes |
|---|---|---|
| Internal beneficiary | `POST /beneficiaries` (`type:'internal'`) | Stores the counterparty's **phone number**, never a wallet id — `beneficiary.service.js#resolveInternalBeneficiaryWallet` re-resolves their current *active* wallet in the needed currency **at payment time**, so a saved beneficiary stays correct even if the counterparty's own wallet set changes later. Rejects adding yourself. |
| External beneficiary | `POST /beneficiaries` (`type: bank_ssipss \| mobile_money_momo \| mobile_money_mgurush`) | Stores `accountRef` (account/mobile-money number) and, for `bank_ssipss`, `bankCode`. |
| List / remove | `GET /beneficiaries`, `DELETE /beneficiaries/:id` | Soft-delete (`status:'removed'`) — ownership-checked, never another user's beneficiary. |

### 2.2 Payment types and rails

| `PAYMENT_TYPE` | Meaning | Resolves to `PAYMENT_RAIL` |
|---|---|---|
| `wallet_transfer` | Between two of the customer's **own** accessible wallets — their private wallet and/or their family's shared wallet (same currency; a customer can only ever hold one wallet per currency, so this is never two private wallets — see §7 for how this authorization check was corrected). | `internal` |
| `p2p_transfer` | Beelapay-to-Beelapay, to a *different* customer — directly by `destinationWalletId`, or via a saved internal beneficiary (phone-resolved at payment time). | `internal` |
| `external_payout` | Out to a saved external beneficiary via a provider adapter. | `bank_ssipss` / `mobile_money_momo` / `mobile_money_mgurush` |

`bank_ssipss` deliberately represents **both** of the brief's bullets "South
Sudan banking/payment rails" and "SSIPSS" with one adapter: SSIPSS
(South Sudan's interbank payment and settlement switch) *is* the rail a real
South-Sudan bank payout would route through, so a second, generic "bank
rail" adapter would have no real-world counterpart — documented in that
adapter's own header comment (`services/paymentProviders/BankSsipssProvider.js`).

### 2.3 Provider adapter architecture + mock providers

| Brief requirement | Implementation |
|---|---|
| Independent integration adapters | `PaymentProviderAdapter` (abstract base, mirrors the existing `IdentityVerificationProvider`/`FxRateProvider` interface-class pattern) → `BankSsipssProvider`, `MomoProvider`, `MGurushProvider`, each a one-line `MockProviderBase` subclass. |
| "Do not assume provider API availability" | Every adapter is backed by `MockProviderBase` — no adapter makes a real outbound network call. |
| 7 configurable simulation behaviors | `PROVIDER_SIMULATION_MODE`: `success`, `failure`, `timeout`, `delayed`, `duplicate_callback`, `invalid_callback`, `outage` — read live from a `ProviderConfig` Mongo document per provider, so the monitoring dashboard can change behavior **without a redeploy**. |
| Provider factory | `services/paymentProviders/index.js#getPaymentProvider(rail)` — a `Map`-cached singleton per rail, mirroring `services/fxRateProvider/index.js`'s own factory. |

**How the mock providers stay genuinely asynchronous without a real network
call** (the one non-obvious design decision in this phase):
`MockProviderBase.initiatePayout` resolves quickly (`accepted`/`rejected`, or
throws for `outage`), and — except in `timeout` mode — schedules a signed
callback via `setTimeout`, delivered **in-process** through a tiny pub/sub
module (`callbackDispatcher.js`) directly into the *exact same*
`ingestProviderCallback` function a real HTTP webhook `POST` would reach.
This means:
- genuine HMAC-SHA256 signing and verification still run (nothing is
  bypassed to make the mock simpler);
- `duplicate_callback` mode really does re-deliver the identical `eventId`
  ~50ms later, exercising real replay protection;
- `invalid_callback` mode really does deliver a deliberately broken
  signature (`'deadbeef'.repeat(8)`), exercising real dead-lettering;
- the real HTTP route (`POST /api/v1/webhooks/payments/:provider`) still
  exists, independently, fully functional — tests exercise it directly too
  (see §5) — and is what a certified real provider integration would call
  later, with no code change to `ingestProviderCallback` itself.

### 2.4 Payment initiation, confirmation and execution

| Functionality item (brief) | Endpoint / mechanism |
|---|---|
| 4. Payment initiation | `POST /payments` — validates request-level concerns (wallet ownership, active currency, beneficiary existence) as plain 4xx errors (never a persisted-then-rejected record for a request that was never a real attempt to move money), then creates the `Payment` already past `INITIATED`→`VALIDATED`. Idempotent: a retried request with the same client-supplied `Idempotency-Key` header returns the original payment. |
| 5. Payment confirmation | `POST /payments/:id/confirm` — the one call that runs PIN → limits → compliance → authorization → execution, in that exact order (see below). |
| 6. Transaction PIN verification | Reuses `pin.service.js#verifyPin` **as-is** (no new PIN logic) — bcrypt-hashed, its own lockout counters independent of login lockout, confirmed by reading the file before reuse. |
| 7. Transaction limits | Reuses `walletLimits.js#assertWithinLimits` **as-is** — sums real posted ledger debits since UTC midnight/month-start, never a separately-maintained counter, checked against `amountMinor`, the total wallet debit. |
| 8. Compliance screening | `complianceScreening.js#screenPayment` — explicit, sandbox-only (mirrors the KYC module's own "never a real vendor" instruction): (a) amount ≥ a per-currency large-transaction threshold, or (b) memo/beneficiary-label contains a mock watchlist fragment (`'SANCTIONED TEST ENTITY'`, `'OFAC-SANDBOX-HIT'`) → `UNDER_REVIEW`; everything else is `CLEAR`. **Never auto-rejects** — only a human `compliance`/`admin`/`super_admin` decision (`POST /admin/payments/:id/compliance-decision`) approves or rejects a flagged payment. |
| 9. Payment authorization | `applyTransition(payment, AUTHORIZED, ...)` once PIN+limits+compliance all pass (or once a flagged payment is approved). |
| 10. Payment execution | `executePayment` — internal rail: an instant 2-leg `postJournal` (debit source, credit destination), settled immediately. External rail: a **hold** (`placeHold`) for `amountMinor` (which already includes the fee) on the source wallet *before* ever calling the provider (so funds can't be double-spent while awaiting an async callback), then `provider.initiatePayout(...)`; stays `PROCESSING` on acceptance, fails and releases the hold on synchronous rejection/outage. |
| 11. Payment status tracking | `GET /payments/:id`, `GET /payments` (mine), `GET /admin/payments` (all, filterable by status) — every transition is recorded in `payment.history[]` with a timestamp, actor and optional note. |
| 12. Payment receipts | `GET /payments/:id/receipt` — `409` until `SETTLED`; a human-readable `receiptNumber` (`BPY-YYYYMMDD-XXXXXXXX`) is generated exactly once, the moment a payment first reaches `SETTLED`. |
| 13. Failed transaction handling | `failPayment` — any synchronous provider rejection/outage, or a verified failure callback, transitions to `FAILED` with a `failureReason`, releases any hold, and notifies the customer. |
| 14. Refunds and reversals | Admin-only (mirrors the M05 admin-only reversal scope decision): `POST /admin/payments/:id/reverse` / `/refund`, calling financial-core's `reverseTransaction`/`refundTransaction` directly against `payment.ledgerTransactionId`, then transitioning the same `Payment` document to `REVERSED`/`REFUNDED` — no new document is created for a reversal/refund. |
| 15. Transaction notifications | `notification.service.js#notify` — a deliberately simple **in-app** `Notification` record (title/body/type/paymentId), written at every key lifecycle transition (settled/failed/under_review/refunded/reversed). Explicitly **not** a push-delivery system in this phase — the existing Firebase push abstraction from an earlier mobile phase is a separate, not-yet-wired concern; this is an intentional scope decision, not an oversight. `GET /me/notifications`, `POST /me/notifications/:id/read`. |

**External payout ledger posting** (on a verified success, via `captureHold`):
debit `WALLET:<source>` for `totalMinor`; credit
`SUSPENSE:BANK_PAYOUT:<currency>` (or `SUSPENSE:MOBILE_MONEY_PAYOUT:<currency>`)
for `amountMinor`; credit `CLEARING:PROVIDER_CHARGE:<rail>:<currency>` for the
provider's own charge, if any; credit `REVENUE:FEES:one_time:<currency>` for the
one-time fee, on a customer's first payment. The provider is told to send the
full `amountMinor`, and the hold reserves `totalMinor`. See `23_Pricing_and_Card.md`.

### 2.5 Security requirements → mechanism

| Brief requirement | Implementation |
|---|---|
| Idempotency | Payment-level: client `Idempotency-Key` header checked against `Payment.idempotencyKey` (unique per customer) before creating a new record. Ledger-level: reuses financial-core's own idempotency (`payment-${payment.id}` as the `postJournal`/`captureHold` key — financial-core's idempotency mechanism itself is unchanged from M05). |
| Signed webhook verification | `MockProviderBase.sign`/`verifySignature` — HMAC-SHA256 over a deterministically key-sorted JSON payload, keyed by `PAYMENT_PROVIDER_WEBHOOK_SECRET` (new required env var), compared with `crypto.timingSafeEqual`. |
| Callback replay protection | `ProviderCallback` model — a unique compound index on `(provider, eventId)`; `ingestProviderCallback` checks for an existing record *before* applying a callback, and a second delivery of the same `eventId` is recorded (`duplicateDeliveryCount`) but never reapplied. |
| Request correlation IDs | `payment.correlationId`, reused consistently across every ledger posting caused by that payment. |
| Provider transaction references | `payment.providerRef`. |
| Retry policies | The dead-letter queue's `retry` action re-signs and re-delivers a stored payload through the exact same `ingestProviderCallback` the original callback used. |
| Dead-letter handling | `DeadLetter` model (`kind`: `invalid_signature` / `unmatched_callback` / `processing_error` / `stale_pending_payment`; `status`: `pending`/`resolved`/`discarded`) — `GET /admin/dead-letters`, `POST /admin/dead-letters/:id/recover` (`retry`/`resolve`/`discard`). |
| Manual exception recovery | `POST /admin/payments/:id/manual-resolve` — forces a stuck external payout (e.g. a simulated provider timeout, which never generates a callback) to `success`/`failure` without waiting for one. `POST /admin/payments/sweep-stale` finds `PROCESSING`/`PENDING` external payments quiet past `PAYMENT_STALE_PENDING_MINUTES` (default 30) with no existing open dead-letter, flips `PROCESSING`→`PENDING` to make the stall visible, and dead-letters it — a manually-triggered endpoint, since no cron infrastructure exists in this sandbox (consistent with how earlier "scheduled" concerns in this codebase have been handled). |

### 2.6 Integration monitoring dashboard

`GET /admin/payment-providers` / `PATCH /admin/payment-providers/:provider`
— live `ProviderConfig` (mode + `delayMs`) per external rail, readable by
`finance_operator`/`compliance`/`admin`/`super_admin` and writable by
`finance_operator`/`admin`/`super_admin`; this is exactly what `getConfig()`
reads on every `initiatePayout` call, so a change here takes effect on the
very next payment attempt, with no redeploy. Built on web
(`AdminPaymentsPage.jsx`) alongside the dead-letter queue and payment
inspection/controlled-operations panel described above.

---

## 3. Non-negotiable rules → mechanism

| Rule (verbatim from the brief) | Where it is actually enforced |
|---|---|
| External providers must never directly modify wallet balances | No provider adapter, mock or otherwise, ever imports or calls `postJournal`/`placeHold`/`captureHold`/`releaseHold` — only `payment.service.js` does, and only in response to its own state-machine logic, never directly from a callback handler's raw payload. |
| All financial movements must pass through the approved ledger posting workflow | Confirmed above — M07 adds an orchestration layer in front of financial-core's unchanged, narrow exported surface; it does not create a second way to move money. |
| Implement an explicit state machine and prevent invalid state transitions | `PAYMENT_TRANSITIONS` + `assertTransition`/`applyTransition` — the only place `payment.status` is ever set; verified directly by a test asserting a `409` on re-confirming an already-`settled` payment (§5). |
| Do not connect to production financial rails without client-approved credentials, certification and regulatory readiness | Every adapter is `MockProviderBase`-backed; no real credentials, HTTP calls, or vendor SDKs exist anywhere in `services/paymentProviders/`. |

---

## 4. A correction made during this phase: wallet-to-wallet transfer authorization

While writing the automated tests (§5), `resolveDestination`'s original
`WALLET_TRANSFER` authorization check compared the **destination** wallet's
`familyId` against the **source** wallet's `familyId`:

```js
if (String(destination.ownerUserId) !== String(actor.sub) &&
    String(destination.familyId || '') !== String(sourceWallet.familyId || '___')) {
  throw ApiError.forbidden(...);
}
```

Since a customer can only ever hold **one wallet per currency** (an M04
rule), the only realistic same-currency wallet-to-wallet pair for one
customer is their own private wallet and their family's shared wallet — but
a private wallet never has a `familyId`, so this comparison could never
succeed for that case: `wallet_transfer` into (or out of) a family's shared
wallet was unreachable. Fixed to check membership properly: if the
destination is a family-owned wallet, `familyAuthz.assertFamilyMembership`
decides access (any active membership — receiving funds doesn't require the
`initiate_transaction` permission that *spending* from a shared wallet
already requires via `resolveAndAuthorizeSourceWallet`); otherwise, direct
ownership is still required as before. This was caught and fixed before any
test run, while designing the test scenarios against the real wallet-
creation constraint, not by a failing test in CI.

---

## 5. Acceptance criteria — verified end to end

> "Create API documentation and automated tests for every payment lifecycle."

**`api/tests/payments.test.js`** (13 tests, full HTTP-layer
integration, hand-mocked Mongoose models + the real ledger Postgres):

- Beneficiary management: create internal/external, reject self-as-
  beneficiary, list, remove.
- Wallet-to-wallet (private ↔ family shared wallet) and P2P transfers
  (direct, and via a saved internal beneficiary): instant settlement,
  idempotent re-initiation returns the same payment, receipt format, a
  `409` on re-confirming an already-settled payment (state-machine
  enforcement).
- Wrong-PIN confirmation (`401`, payment stays `VALIDATED`) and the daily
  spending-limit check running *before* compliance screening (`409
  DAILY_LIMIT_EXCEEDED`).
- Compliance screening: a mock-watchlist memo routes to `UNDER_REVIEW`;
  both the `reject` and `approve`-then-execute-to-`SETTLED` compliance-
  decision paths.
- External payouts via every relevant mock-provider simulation mode:
  `success` (settles once the signed callback self-delivers), `failure`
  (fails synchronously, hold released, verified via `heldMinor`), `outage`
  (fails synchronously), `duplicate_callback` (second delivery never
  re-applied — verified by the wallet's ledger balance only ever moving
  once), `invalid_callback` (dead-lettered as `invalid_signature`, payment
  stays `PROCESSING`), `timeout` (stays `PROCESSING`; the stale-sweep
  endpoint runs without error; manual exception recovery resolves it to
  `SETTLED`).
- Admin: reverse and refund a settled payment (and reject reversal of a
  non-settled one, `409`); provider-config list/set (incl. rejecting an
  unknown provider name, `400`) for the monitoring dashboard; role-gated
  payment listing (`403` for a `customer` role).

### Test results (reproduce with `npm test --workspace=api`)

```
api
✓ tests/financialCore.test.js   (14 tests)
✓ tests/payments.test.js        (13 tests)   ← this phase
✓ tests/auth.test.js            (20 tests)
✓ tests/kyc.test.js             (14 tests)
✓ tests/profile.test.js         (6 tests)
✓ tests/health.test.js          (2 tests)

Test Files  6 passed (6)
     Tests  69 passed (69)
```

`npm run lint --workspace=api` → 0 problems.
`npm run lint --workspace=packages/financial-core` → 0 problems (unchanged
by this phase beyond the one new chart-of-accounts export).
`npm run test --workspace=packages/financial-core` → 13/13 passed
(unaffected — financial-core's own exported surface was not changed).
`npm run lint --workspace=client` → 0 problems.
`npm run test --workspace=client` → 4/4 passed (pre-existing component
tests, unaffected).
`npm run build --workspace=client` → production build succeeds.
The app boots (`createApp()`) with the full route set mounted, including
every new payments/beneficiaries/notifications/webhook route (the webhook
route mounted with its own raw-body parser **before** the global JSON
parser — see §6), and the updated OpenAPI spec parses without error.

---

## 6. Webhook route wiring (`app.js`)

```js
app.use('/api/v1/webhooks/payments', express.raw({ type: '*/*', limit: '256kb' }), webhookRouter);
app.use(express.json({ limit: '1mb' }));
```

The webhook router is mounted **before** the global `express.json()`
middleware, with its own `express.raw()` parser scoped to that one path, so
`ingestProviderCallback`'s signature verification runs over the exact raw
bytes a provider signed — never a re-serialized JSON object — mirroring
real-world practice (e.g. Stripe webhooks). The route is deliberately never
behind `requireAuth`: an external provider cannot present one of Beelapay's
own JWTs, so authenticity comes entirely from the HMAC signature. The route
handler itself wraps `ingestProviderCallback` in a try/catch and always
responds `200` (even on an unexpected internal error) so a provider's own
retry policy is never triggered by something only a human can fix — that
case is dead-lettered instead.

---

## 7. Client coverage

- **Web** (`client/src/features/payments`):
  - `PaymentsPage.jsx` — customer-facing: initiate a payment (all three
    types), inline PIN-confirmation form per validated payment, payments
    list with live status, receipt view, beneficiary management
    (create/list/remove), unread in-app notifications with mark-as-read.
  - `AdminPaymentsPage.jsx` — the integration monitoring dashboard: live
    per-provider simulation config (mode + delay, editable without a
    redeploy), the dead-letter/manual-exception queue (retry/resolve/
    discard), a filterable payments list with compliance-decision/reverse/
    refund/manual-resolve controls and a stale-sweep trigger — role-gated
    client-side (in addition to server-side enforcement) the same way
    `AdminLedgerPage.jsx` already was.
  - `AppShell.jsx`'s nav now includes "Payments" for every customer, and
    "Payment monitoring" alongside the existing "Ledger admin" link for
    finance/compliance/admin roles.
- **Mobile** (`../mobile/lib/features/payments`): the customer side only
  (payments, beneficiaries, notifications) — `PaymentsScreen`, built against
  the same endpoints via the existing Dio-based `ApiClient`, money formatted
  via the existing `BigInt`-based `minorToDisplay` helper. The integration
  monitoring dashboard is **web only**, per the same WEB/ADMIN split
  decision already established for the ledger admin console in the prior
  phase. As with every prior mobile deliverable in this repository, this
  code has **not** been run through `flutter pub get` / `flutter analyze` /
  `flutter test` (no Flutter SDK in this sandbox) and must be verified on a
  machine with Flutter installed before being treated as working.

---

## 8. New environment variables

| Variable | Required | Notes |
|---|---|---|
| `PAYMENT_PROVIDER_WEBHOOK_SECRET` | Yes, min 16 chars, no default | HMAC key shared across all three mock providers (they're all mocks Beelapay controls — documented as sufficient for this sandbox phase; a real integration would use a per-provider secret). |
| `PAYMENT_STALE_PENDING_MINUTES` | No, default `30` | How long an external payout may sit in `PROCESSING`/`PENDING` with no callback before the stale-sweep endpoint flags it. |

---

## 9. Explicitly out of scope / deferred (consistent with the brief)

- No real SSIPSS, MoMo, mGurush, bank or KYC-provider credentials or
  certification exist or are implied — every provider is `MockProviderBase`-
  backed, by instruction.
- Notifications are an **in-app record**, not a push-delivery system — the
  existing Firebase push abstraction from an earlier mobile phase remains a
  separate, not-yet-wired concern; wiring the two together is a reasonable
  next phase, not part of this one.
- No cron/scheduler infrastructure exists in this sandbox — the stale-
  payment sweep is a manually-triggered admin endpoint, consistent with how
  "scheduled" concerns have been handled throughout this codebase.
- Reversal and refund remain **admin-only** in this MVP, mirroring the M05
  scope decision — no customer-initiated dispute/refund-request flow yet.
- FX spread/fee mechanics (M06) are unchanged by this phase; an
  `external_payout` always uses the payment's own currency (no FX
  conversion is folded into a payout in this phase).
- Merchant, USSD and reconciliation-automation modules remain unchanged
  from their prior-phase foundations/placeholder state — this module does
  not touch them, per "do not proceed with the next module."
