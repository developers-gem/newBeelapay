# 13 — M08/M09 Merchant & E-Payments, USSD & SMS: Implementation Record

**Status:** Implemented, tested, documented. Per the module brief's
instruction ("Do not proceed with the next module until this module is
implemented, tested and documented"), this phase builds directly on the
completed M01-M07 foundations (`10_M01_M02_Identity_KYC_Implementation.md`,
`11_M03-M06_Financial_Core_Implementation.md`,
`12_M07_Payment_Orchestration_Implementation.md`) and does not modify
financial-core's exported surface at all — every merchant/QR/USSD money
movement reuses M07's existing `payment.service.js` lifecycle
(`INITIATED→VALIDATED→AUTHORIZED→PROCESSING→POSTED→SETTLED`) rather than
creating a second one.

**Scope:** Module M08 (Merchant & E-Payments: registration, KYB, approval,
dashboard, dynamic QR payments, settlement, reporting, refund requests) and
Module M09 (USSD *247# — 10 journeys — and an SMS notification adapter),
as specified in the Phase F brief. Backend (Node/Express/Mongoose + the
existing PostgreSQL ledger), web (React — merchant portal + admin
monitoring) and mobile (Flutter — customer-side QR scan/pay, not
build-verified here — see §8) are all covered.

**Nothing here is connected to a real telco/USSD aggregator or SMS
gateway.** The USSD "gateway" is a mock HTTP endpoint
(`POST /api/v1/ussd/session`) standing in for a telco/aggregator callback,
and every SMS send goes through the same sandbox mock transport M01 already
used for OTP delivery. See `documentation/14_M08_M09_Provider_Configuration_Requirements.md`
for exactly what a real integration of either would need.

---

## 1. Merchant & E-Payments (M08)

### 1.1 Data model

A **Merchant** (`api/src/models/merchant.model.js`) is a business
profile owned by an existing Beelapay customer (the registering user, the
"owner") — never a separate login/identity. A merchant never gets its own
Mongoose `Wallet`: its settlement balance is a **ledger-only account**
(`MERCHANT_SETTLEMENT:<merchantId>:<currency>`, added to
`packages/financial-core/src/chartOfAccounts.js`), read via
`getAccountByCode`+`reconcileAccount` — exactly matching the chart of
accounts already laid out in `04_Financial_Ledger_Design.md` Section 2
("Merchant liability | `MERCHANT_SETTLEMENT:<merchantId>:<currency>`").

Two independent status fields, by design:

| Field | Values (`constants/merchants.js`) | Meaning |
|---|---|---|
| `kybStatus` | `not_submitted → submitted → under_review → {additional_info_required → submitted, approved, rejected → submitted}` | Document review state — mirrors `KYC_STATUS`/`KYC_TRANSITIONS` exactly: the same sandbox-only, never-auto-approved, human-review pattern applied to a business instead of an individual. |
| `status` | `pending_approval → {active, rejected}`, `active ↔ suspended → closed`, `rejected → pending_approval` (resubmission) | Overall account status. A merchant can only transact (generate QR requests, receive merchant payments) while `status === active`, which is only reachable once `kybStatus === approved` (brief: "Merchant approval workflow"). |

KYB documents (`business_registration_certificate`,
`tax_registration_certificate`, `proof_of_business_address`,
`owner_identity_document`) reuse the **existing** identity-document upload
pipeline from M02 (`IdentityDocument` model, `/kyc/documents` private-storage
endpoints) rather than a parallel upload stack — a deliberate reuse
decision, not a new document-storage system.

### 1.2 Endpoints (`/api/v1/merchants`, owner- and role-gated)

| Capability (brief) | Endpoint |
|---|---|
| Merchant registration | `POST /merchants` |
| Business profile | `GET /merchants`, `GET /merchants/:id`, `PATCH /merchants/:id` |
| Merchant KYC/KYB status + approval workflow | `POST /merchants/:id/kyb/submit` (owner); `POST /admin/merchants/:id/kyb-decision` (`KYC_REVIEWER_ROLES`: compliance/admin/super_admin) |
| Merchant account status | `POST /admin/merchants/:id/status` (`FINANCE_OPERATOR_ROLES`: finance_operator/admin/super_admin) — suspend/reactivate/close |
| Merchant dashboard: settlement balance | `GET /merchants/:id/balance?currency=` |
| Transaction history | `GET /merchants/:id/transactions` |
| Settlement history | `GET /merchants/:id/settlements` |
| Daily and monthly reporting | `GET /merchants/:id/reports?granularity=daily\|monthly` |
| QR code generation / Payment request generation | `POST /merchants/:id/payment-requests`, `GET /merchants/:id/payment-requests`, `GET /merchants/payment-requests/:requestId/qr`, `DELETE /merchants/payment-requests/:requestId` (cancel) |
| Refund request workflow | `POST /merchants/:id/refund-requests` (merchant files), `GET /merchants/:id/refund-requests`; `GET /admin/refund-requests` + `POST /admin/refund-requests/:id/decision` (`FINANCE_OPERATOR_ROLES`) |
| Admin merchant listing | `GET /admin/merchants`, `GET /admin/merchants/:id` (`KYC_REVIEWER_ROLES`) |

Ownership is enforced on every owner-facing route (`loadActiveMerchantOr404`
checks `merchant.ownerUserId === actor.sub`) — a merchant owner can never
read or act on another merchant's data by guessing an id.

### 1.3 QR payment requests (dynamic QR)

`MerchantPaymentRequest` lifecycle (`QR_PAYMENT_REQUEST_STATUS`):
`active → {paid, expired, cancelled}` (all terminal). Functionality items:

| Brief item | Mechanism |
|---|---|
| Dynamic QR payment requests | `createPaymentRequest` — `amountMinor` optional: present = a fixed-price request; omitted = an "open" request, the customer enters the amount (mirrors a USSD merchant-code payment with no fixed price). |
| Unique payment reference | `reference`: a `BPQ-`-prefixed, randomly-generated, uniquely-indexed string — never reused. |
| Merchant identification | Every request carries `merchantId`; the QR payload and the `/pay/resolve` response both include `merchantName`, resolved live from the `Merchant` record (never baked into a static image that could go stale). |
| TTL | `QR_PAYMENT_REQUEST_TTL_SECONDS = 600` (10 minutes) — `resolvePaymentRequestForCustomer` lazily flips an elapsed `active` request to `expired` the moment it's next read, rather than relying on a background sweep. |
| Customer payment confirmation | The customer-facing `GET /api/v1/pay/resolve?requestId=\|reference=` (`customerQrRouter`, behind `requireAuth`) returns `{...request, merchantName, payable}` — `payable` is only `true` while `status === active` — **before** anything PIN-related is asked, so a stale/expired/already-paid/cancelled code is caught first. |
| Transaction PIN verification | Reuses M07's **unchanged** `pin.service.js#verifyPin` via the ordinary payment-confirmation flow (`POST /payments/:id/confirm`) — a merchant QR payment is `type: 'merchant_payment'`, and goes through exactly the same PIN→limits→compliance→authorization→execution pipeline as every other payment type. No parallel PIN-handling code exists for QR payments. |
| Payment receipt | The same `GET /payments/:id/receipt` / `receiptNumber` (`BPY-YYYYMMDD-XXXXXXXX`) M07 already built — no merchant-specific receipt format. |
| Duplicate payment prevention | Enforced in application code **at initiation time**, not only at settlement: `createPayment` for `type: 'merchant_payment'` loads the `MerchantPaymentRequest` and rejects (`409`) if `request.status !== active` **or** `request.paymentId` is already set — so a second customer's initiate attempt against an already-claimed-but-unconfirmed request is rejected immediately, and a third attempt after the first has settled is rejected too (both cases are covered by a dedicated test, §4). |
| Merchant settlement record | `executePayment`'s `MERCHANT_QR` branch posts a 3-leg journal: debit the customer's wallet for the gross `amountMinor`; credit `MERCHANT_SETTLEMENT:<merchantId>:<currency>` for the net (`amountMinor − feeMinor`); credit `CLEARING:MERCHANT_FEE:<currency>` for `feeMinor` (only if `feeMinor > 0`) — `MERCHANT_DISCOUNT_RATE_BPS = 150` (1.5%, `constants/payments.js`). The three legs always balance exactly. |

### 1.4 Refund requests

A **merchant** can only *file* a refund request on one of its own settled
payments (`POST /merchants/:id/refund-requests` → `REFUND_REQUEST_STATUS.pending`)
— it can never move money directly. A **finance_operator/admin/super_admin**
actions it (`POST /admin/refund-requests/:id/decision`, `approve`/`reject`):
an `approve` decision calls the **same** `adminRefundPayment` function M07's
own admin-initiated refund already used — a single code path for all refund
money movement, merchant-filed or operator-initiated. (See §3 for a
correctness fix this phase made to that function.)

### 1.5 Web merchant portal

`client/src/features/merchants/MerchantPortalPage.jsx`: registration form
(shown to an owner with no merchant yet); business-profile editor; KYB
document upload (reusing the existing `kyc.api.js` upload/list calls,
filtered to the 4 merchant document types) + submit-for-review; settlement
balance with a currency selector; dynamic QR payment-request creation
(fixed or "open" amount) with an inline QR image, list, and cancel;
transaction history (gross/fee/net/status/receipt); settlement history;
daily/monthly reporting with a granularity toggle; refund-request filing
(from a dropdown of the merchant's own settled transactions) + status list.
All transacting sections (balance/QR/history/reporting/refunds) render only
once `merchant.status === 'active'` — a `pending_approval`/`rejected`/
`suspended` merchant sees only registration/profile/KYB.

`client/src/features/merchants/AdminMerchantsPage.jsx`: merchant list +
status filter + KYB decision actions (role-gated `KYC_REVIEWER_ROLES`) +
suspend/reactivate (role-gated `FINANCE_OPERATOR_ROLES`); the pending
merchant refund-request queue; the SMS gateway config + recent-messages
table (§2.4); the USSD session monitoring table (§2.2). Both pages are
wired into `App.jsx`'s routes and `AppShell.jsx`'s nav (the latter's
monitoring section gated the same way the M07 payment-monitoring link
already was).

### 1.6 Mobile: merchant QR scanning + payment confirmation

`../mobile/lib/features/merchants/` (new feature folder, mirroring every
prior mobile feature's `data/application/presentation` structure):

- `data/merchants_api.dart` — `resolvePaymentRequest({requestId, reference})`
  calling the same `GET /pay/resolve` the web portal's own "pay by code"
  fallback would use.
- `application/merchants_providers.dart` — a single `Provider<MerchantsApi>`,
  identical in shape to every other feature's provider file.
- `presentation/merchant_pay_screen.dart` — a three-step screen: (1) scan a
  QR with `mobile_scanner` (new pubspec dependency) **or** type the
  reference printed under the code, for low-light/low-connectivity fallback
  — the same `reference` a USSD customer would type at a merchant; (2)
  resolve it and show "Pay `<business>` `<amount>`" before anything
  sensitive is asked, using the server's `payable` flag so a tampered or
  stale QR image can never show a wrong amount (everything is re-fetched
  and re-validated server-side); (3) confirm with the transaction PIN. The
  actual money movement reuses the **existing** `PaymentsApi.initiatePayment`
  /`confirmPayment` methods (M07) with `type: 'merchant_payment'` and
  `merchantPaymentRequestId` — extended this phase to accept those two
  optional parameters (and make `amountMinor`/`currency` optional, since an
  "open" request needs the customer to type an amount while a fixed-amount
  request doesn't) rather than duplicating payment-initiation logic for QR.
  Reached from a new "Pay a merchant" entry on `DashboardScreen`, routed via
  `GoRoute('/merchants/pay')`.

As with every prior mobile deliverable in this repository, this code has
**not** been run through `flutter pub get` / `flutter analyze` / `flutter
test` (no Flutter SDK in this sandbox) and must be verified on a machine
with Flutter installed before being treated as working.

---

## 2. USSD & SMS (M09)

### 2.1 USSD architecture (*247#)

Two real-world USSD implementation conventions exist: **stateless replay**
(the aggregator resends the customer's *entire* input history on every
request, and the backend recomputes state from scratch) and **stateful
session** (the backend persists session state itself, keyed by the
aggregator-assigned session id). This phase uses the **stateful** model —
`UssdSession` (`api/src/models/ussdSession.model.js`) persists
`{sessionId, phoneNumber, userId, status, flow, step, context, retryCount,
lastRequestKey, expiresAt, completedAt}` — because it maps far more directly
onto the brief's own explicit requirements ("session management", "session
expiry", "retry handling", "transaction timeout handling", "no duplicate
transaction execution") than re-deriving all of that from a replayed input
string would.

`services/ussdGateway` / `POST /api/v1/ussd/session` (`ussd.routes.js`,
deliberately **not** behind `requireAuth` — a real telco/aggregator cannot
present one of Beelapay's own JWTs) is the mock entry point standing in for
a real telco/aggregator's callback. It accepts `{sessionId, phoneNumber,
input}` and returns `{screen, sessionStatus}` — JSON here (since this mock
is driven by tests/a simulator), where a real aggregator integration would
instead expect the two-state **`CON `/`END `** plain-text response
convention (`USSD_RESPONSE_PREFIX`) real Sub-Saharan USSD aggregators use
(e.g. Africa's Talking-style): `CON ` means "show this screen, keep the
session open, expecting more input"; `END ` means "show this screen, then
terminate". `ussd.service.js#handleUssdRequest` computes both representations
internally; only the JSON shape is exposed at this mock boundary (see
`documentation/14_M08_M09_Provider_Configuration_Requirements.md` for what a
real aggregator integration would need instead).

**Session engine (`ussd.service.js`), in the exact order it checks things:**

1. **Terminal-status short-circuit** — if the loaded session's `status` is
   anything other than `active` (i.e. `completed`/`expired`/`timed_out`/
   `aborted`), the request is rejected with a generic "session has ended,
   please dial again" message **before** any other check runs. This is the
   actual mechanism that prevents a successfully-completed money-moving
   action from ever re-executing on retry (brief: "no duplicate transaction
   execution") — once a transfer/payment confirmation has moved the session
   to `completed`, resending the identical confirmation request can never
   reach the handler again, regardless of what the handler itself does.
   Verified directly by a test, not just by reading the code (§4).
2. **Idle-expiry check** — if `now > session.expiresAt` for an otherwise
   `active` session, it's flipped to `expired` and rejected the same way
   (`USSD_SESSION_IDLE_TTL_SECONDS = 120` general idle timeout;
   `USSD_CONFIRMATION_TIMEOUT_SECONDS = 60`, a shorter, dedicated timeout
   applied specifically while a PIN confirmation is pending — the brief
   calls transaction-timeout handling out as its own requirement, distinct
   from general session expiry, even though both ultimately compare against
   the same `expiresAt` field).
3. **Replay-guard** — `requestKey = "${flow}:${step}:${input}"` is compared
   against `session.lastRequestKey`. An identical repeated request (the
   customer's handset re-sending because the first response was lost on a
   poor connection — brief: "low-connectivity support") returns the
   **cached** screen without re-running the handler or incrementing
   `retryCount` a second time; a genuinely different input proceeds
   normally.
4. **Dispatch** — the matching flow handler (`ussdFlows.js`) runs and
   returns a state patch, which is persisted back onto the session.

**Retry handling:** `USSD_MAX_RETRIES_PER_STEP = 3` — three consecutive
invalid inputs at one menu (wrong PIN, an unmapped menu option, etc.) abort
the session (`status: aborted`) rather than looping forever; the counter
resets whenever a *valid* input is accepted at that step.

**Secure PIN handling:** USSD login reuses `pin.service.js#verifyPin`
directly (no JWT is ever issued for a USSD session — `UssdSession.userId`
*is* the authenticated session, checked on every subsequent request in that
same flow). A wrong PIN increments the USSD-level retry counter (not the
PIN service's own separate lockout counter) up to the abort limit; `
PIN_MAX_ATTEMPTS` (the PIN service's own, independent lockout) defaults
higher (5) than `USSD_MAX_RETRIES_PER_STEP` (3), so a USSD session aborting
after 3 wrong attempts does **not** simultaneously lock the customer's real
PIN — confirmed directly by a test (§4).

### 2.2 The 10 journeys (`ussdFlows.js`)

| # | Journey | Notes |
|---|---|---|
| 1 | Registration | Collects name/phone/PIN over several screens; on completion, creates the `User` (status `active`, `phoneVerified: true` immediately — the phone number is network-authenticated by the act of dialing in, so no separate OTP step), creates a personal **SSP** wallet via the existing `wallet.service.js#createPersonalWallet`, and — a bug found and fixed this phase (§3) — immediately **activates** it (`walletService.activateWallet`), since a USSD-only customer has no other channel through which to call `POST /wallets/:id/activate` themselves; a brand-new wallet otherwise defaults to `PENDING` and every subsequent money-moving journey would 409. Sends a registration-confirmation SMS. |
| 2 | Login / PIN authentication | Phone number → `verifyPin` against the existing user record; rejects a suspended account. |
| 3 | Balance inquiry | Reads the customer's SSP wallet balance via the existing `wallet.service.js` balance read — no separate balance-computation logic. |
| 4 | Transaction history | Reads `wallet.service.js#getHistory` — the same ledger-backed history the web/mobile wallet screens already read. |
| 5 | Beneficiary management | Add (by phone) and list saved beneficiaries, via the existing M07 `beneficiary.service.js#createBeneficiary` — same call shape, same stored records the web/mobile payments screens use. |
| 6 | Wallet-to-wallet transfer | To a family member's shared wallet or another saved/typed phone-resolved beneficiary — goes through the existing M07 `payment.service.js` internal-rail path (instant settlement), confirmed with the transaction PIN. |
| 7 | Payment | Pay a merchant by typed reference (the same `reference` a QR payload encodes) — resolves it the same way the mobile/web QR flow's `/pay/resolve` does, then confirms with PIN through the same `merchant_payment` path. |
| 8 | Transaction confirmation | Not a separate journey so much as the common final step of 6/7: amount + counterparty review screen → PIN entry → execute. Guarded by the engine's own duplicate-prevention/timeout mechanisms (§2.1), not flow-specific code. |
| 9 | PIN change | Old PIN → new PIN (twice) → `pin.service.js`'s existing change-PIN logic; triggers a security-alert SMS. |
| 10 | Help and support | A static informational screen (support phone number/hours) — the one journey with no backend side effects. |

USSD transacts in **SSP only** (`USSD_CURRENCY = 'SSP'`) — a deliberate MVP
scope simplification (no in-session currency selection menu), documented
here rather than left implicit.

### 2.3 SMS notification adapter

`services/sms/smsNotificationService.js#sendTypedSms` is the single
dispatcher every notification path calls through
(`SMS_MESSAGE_TYPE`: `otp`, `registration_confirmation`,
`transaction_debit`, `transaction_credit`, `payment_confirmation`,
`security_alert`). It builds directly on the **existing** sandbox transport
(`services/notifications/smsAdapter.js#sendSms`, already used for OTP
delivery since the M01 foundations phase) rather than replacing it, and adds
exactly what M09 asks for on top:

- A configurable mock-gateway simulation mode (`SmsConfig`, one document,
  mirroring M07's `ProviderConfig` pattern exactly): `SMS_SIMULATION_MODE`
  — `success`, `failure`, `delayed`, `outage` — readable/writable live via
  `GET`/`PATCH /admin/sms/config` (`LEDGER_VIEWER_ROLES`/`FINANCE_OPERATOR_ROLES`),
  so "simulate ... delayed SMS messages" (brief) is something a test, or an
  operator, can actually configure and observe without a redeploy.
- A durable outbound log (`SmsMessage`: `{userId, to, type, body, status,
  simulationMode, queuedAt, sentAt, deliveredAt, failedAt, failureReason}`),
  read by `GET /admin/sms/messages` for the admin monitoring view.

**Mode behavior:** `success` marks `sent`+`delivered` immediately. `failure`
marks `failed` immediately with a reason. `delayed` marks `sent`
immediately, then flips to `delivered` only after `SMS_DEFAULT_DELAY_MS`
(150ms default) elapses, via an unref'd `setTimeout` — exactly mirroring how
M07's mock payment providers self-deliver a delayed callback. `outage`
marks `failed` immediately, simulating a gateway that is simply down.

**All SMS sending is best-effort**, wrapped in try/catch at every call site,
and **never** fails the underlying business transaction — a registration,
OTP issuance, or payment still succeeds even if its notification SMS fails
to "send" (brief intent: notification, not a transactional side effect the
customer's own action should roll back on).

### 2.4 Admin monitoring

`GET /admin/ussd/sessions` (`LEDGER_VIEWER_ROLES`) lists recent `UssdSession`
documents (phone/flow/step/status/retryCount/timestamps) for operational
visibility into stuck or aborted sessions. Both this and the SMS
config/message endpoints (§2.3) are surfaced on `AdminMerchantsPage.jsx`
(web) alongside the merchant/refund-request queues — there is no separate
"USSD admin" page, since the volume and shape of this data fits naturally
alongside the other M08/M09 monitoring concerns on one screen.

---

## 3. Corrections made during this phase

**1. `adminRefundPayment` could not refund a merchant QR payment.**
Financial-core's generic `refundTransaction` only supports a simple 2-leg
original transaction (`postingService.js` throws `InvalidLegsError` for
anything else), but a merchant QR payment with `feeMinor > 0` posts **3**
legs (§1.3). Fixed by adding a dedicated branch in
`payment.service.js#adminRefundPayment`: for `payment.rail ===
MERCHANT_QR`, it computes a proportional fee-refund split
(`refundFeeMinor = refundAmountMinor * originalFeeMinor / payment.amountMinor`)
and posts its own explicit reversal via `postJournal` directly (debit the
merchant's settlement account for the net refund, credit the customer's
wallet for the full refund amount, debit the fee-clearing account for the
refunded fee portion if nonzero) — a schema-valid `type: 'refund'`
transaction per migration `003_holds_refunds_metadata.sql`'s CHECK
constraint. Every other payment rail (internal 2-leg transactions)
continues to use the original `refundTransaction` call, unchanged. Found
while writing `merchants.test.js`'s refund-workflow test (initial result:
the finance-approval call returned `400` instead of `200`), not by a
pre-existing report.

**2. USSD registration never activated the new wallet.**
`wallet.service.js#createPersonalWallet` defaults a brand-new wallet to
`WALLET_STATUS.PENDING` (by design — every other channel's registration
flow expects the customer to call `POST /wallets/:id/activate` themselves
afterward), and `payment.service.js#resolveAndAuthorizeSourceWallet` rejects
any non-`ACTIVE` source wallet with a `409`. A USSD-only customer has no
other channel through which to call that activation endpoint, which would
have permanently blocked Balance/Transfer/Payment journeys for every
USSD-registered customer. Fixed by calling
`walletService.activateWallet(wallet.id, walletCtx)` immediately after
wallet creation inside `handleRegister`. Caught proactively while writing
the USSD test suite (before any balance/transfer test was run against a
USSD-registered user), by tracing `resolveAndAuthorizeSourceWallet`'s own
`wallet.status !== ACTIVE` check back to its root cause.

**3. Adding SMS sending broke five pre-existing, otherwise-unrelated test
files.** Wiring `sendTypedSms` calls into the **shared** `otp.service.js`/
`auth.service.js`/`pin.service.js` code paths (used by essentially every
test file that registers a user, verifies an OTP, or exercises PIN lockout)
meant every pre-existing test file that didn't already mock the new
`SmsConfig`/`SmsMessage` Mongoose models started hanging on Mongoose's
default command-buffering timeout (no real MongoDB connection exists in
this test environment) and then failing with `401`s once the timeout
elapsed. Diagnosed methodically — ruled out a Postgres lock via
`pg_stat_activity`, ruled out a slow ledger connection via a standalone
script (resolved in 29ms), then timed a single simplest `payments.test.js`
test and observed it took ~20s before a `401`, pointing squarely at an
unmocked-model hang rather than an actual deadlock. Fixed by adding the same
`SmsConfig`/`SmsMessage` mock scaffold `merchants.test.js`/`ussdSms.test.js`
already used to all five affected pre-existing files (`auth.test.js`,
`financialCore.test.js`, `kyc.test.js`, `profile.test.js`,
`payments.test.js`). Confirmed via a full `npx vitest run`: all 111 tests
across the whole `api` suite pass together.

---

## 4. Acceptance criteria — verified end to end

> "Simulate failed USSD sessions, expired sessions, duplicate requests,
> incorrect PINs and delayed SMS messages."

**`api/tests/merchants.test.js`** (18 tests): merchant registration +
role grant + cross-merchant ownership isolation; business-profile update;
full KYB submit→compliance-approve flow (asserts the settlement account is
provisioned and reads a real `0` balance); KYB reject with a reason; KYB
submission with an undeclared/wrong document type rejected (`400`); a
non-reviewer role forbidden (`403`) from a KYB decision; admin
suspend/reactivate; QR payment-request creation with a real, decodable
QR image (`data:image/png;base64,...`) carrying the correct payload fields;
unauthenticated-safe-shaped `/pay/resolve` lookup by both reference and
requestId; a full merchant QR payment end to end (1.5% fee verified via the
settlement account balance on a known gross amount; settlement/transaction/
report endpoints all checked); **duplicate-payment prevention** (a second
customer's initiate against an already-claimed-but-unconfirmed request gets
`409`, and a third attempt after settlement also gets `409`); expired-QR
rejection (force-expired, then resolved); an open (no-fixed-amount) request
requiring a client-supplied amount; merchant cancellation of an unpaid
request; and the full refund-request workflow (merchant files → finance
approves via the corrected `adminRefundPayment` → finance rejects a second
request → an over-amount request is rejected with `400`).

**`api/tests/ussdSms.test.js`** (24 tests): full USSD registration end
to end (wallet auto-activation verified directly against the wallet store;
registration-confirmation SMS verified against the SMS-message store); a
two-concurrent-registration-sessions race (both sessions interleaved up to
the `confirm_pin` step *before* either actually creates its `User` record,
so the second session's confirm genuinely exercises `handleRegister`'s own
internal re-check); existing-customer login; suspended-account login
rejection; **incorrect PINs with the retry limit → abort** (3 wrong
attempts hit `USSD_MAX_RETRIES_PER_STEP` and the session aborts, without
separately locking the customer's real PIN record — verified by then
successfully logging in with the correct PIN in a fresh session);
**duplicate-request replay guard** (an identical wrong-PIN resend returns
the cached screen without incrementing `retryCount` a second time, checked
directly against the session store); **no-duplicate-transaction-execution**
(a wallet-to-wallet transfer confirmed once, then the exact same
confirmation request resent returns "session has ended" and the payment
store still shows exactly one payment); an **expired/idle session**
(force-expired, then rejected with a timeout message and `status:
expired`, and a further request against it gets "session has ended");
invalid-main-menu-option abort after 3 strikes; the Balance/History/
Beneficiary-add-and-list/Wallet-to-family-transfer/P2P-by-phone-transfer/
Pay-a-merchant-by-typed-reference-with-PIN/PIN-change/Help journeys (3-10),
each verified individually (the merchant-payment journey runs against a
fully registered-and-approved merchant + active payment request, set up via
the same merchant-service functions `merchants.test.js` exercises); admin
USSD session listing + its own RBAC rejection; SMS: default
success-mode OTP delivery, **delayed-mode** (message `sent` immediately
then `delivered` only after `delayMs`, verified by polling the message
store), **outage-mode** (message `failed` immediately but the
registration/OTP-verify flow still succeeds regardless — best-effort,
non-blocking), a security-alert SMS fired on PIN lockout, and admin
SMS-message listing.

Two self-authored test mistakes were caught and corrected during this
phase's own test-writing (not user-reported): an incorrect assumption that
re-dialing an already-registered phone shows the registration menu again
(it actually routes straight to login — fixed by rewriting that assertion
and adding the race-condition test described above instead), and an invalid
"too many invalid menu selections" test whose third input accidentally
evaluated to a *valid* menu option (fixed by using three genuinely invalid
inputs).

### Test results (reproduce with `npm test --workspace=api`)

```
api
✓ tests/financialCore.test.js   (14 tests)
✓ tests/payments.test.js        (13 tests)
✓ tests/merchants.test.js       (18 tests)   ← this phase (M08)
✓ tests/ussdSms.test.js         (24 tests)   ← this phase (M09)
✓ tests/auth.test.js            (20 tests)
✓ tests/kyc.test.js             (14 tests)
✓ tests/profile.test.js         (6 tests)
✓ tests/health.test.js          (2 tests)

Test Files  8 passed (8)
     Tests  111 passed (111)
```

`npm run lint --workspace=api` → 0 problems.
`npm run lint --workspace=packages/financial-core` → 0 problems (unchanged
beyond the one new `MERCHANT_SETTLEMENT`/`CLEARING:MERCHANT_FEE`
chart-of-accounts export — no posting-service logic was touched).
`npm run test --workspace=packages/financial-core` → 13/13 passed
(unaffected — financial-core's own exported surface was not changed; the
M08 refund fix lives entirely in `api`'s own `payment.service.js`,
calling the existing `postJournal` primitive the same way M05/M06/M07
already did).
`npm run lint --workspace=client` → 0 problems.
`npm run test --workspace=client` → 4/4 passed (pre-existing component
tests, unaffected — no new page-level tests were added, matching the
existing precedent that this app has only component unit tests, not
page-integration tests).
`npm run build --workspace=client` → production build succeeds.
The app boots (`createApp()`) with the full route set mounted, including
every new `/merchants`, `/pay`, `/ussd` and admin M08/M09 route, and the
updated OpenAPI spec parses without error.

---

## 5. New environment variables

None. Both the merchant/QR module and the USSD/SMS module reuse every
existing env var (`PIN_MAX_ATTEMPTS`, `DOCUMENT_*`, `PAYMENT_PROVIDER_WEBHOOK_SECRET`,
etc.) unchanged — simulation modes for both the mock USSD gateway's
behavior and the mock SMS gateway are runtime-editable Mongo documents
(`SmsConfig`; the USSD gateway itself has no equivalent "simulation mode"
config, since the session engine's own state machine already fully
determines its behavior from the stored session), the same pattern already
established for `ProviderConfig` in M07.

---

## 6. Explicitly out of scope / deferred (consistent with the brief)

- No real telco/USSD aggregator or SMS gateway credentials, certification,
  or short-code/service-code registration exist or are implied — see
  `documentation/14_M08_M09_Provider_Configuration_Requirements.md` for what
  a real integration of each would need.
- USSD transacts in SSP only — no in-session currency-selection menu.
- Merchant refund requests are **merchant-filed, operator-decided only** —
  there is no automatic/instant refund path, mirroring the M05/M07
  admin-only reversal/refund scope decision already made twice before.
- No cron/scheduler infrastructure exists in this sandbox — nothing in this
  phase needed one (the QR-request TTL is checked lazily on read, and the
  USSD session TTLs are checked on the next request against that session,
  exactly like the brief's own "session expiry" requirement implies —
  neither needs a background sweep).
- The USSD admin/SMS-monitoring UI is **web only** — the same WEB/ADMIN
  split decision already made for the M07 payment-monitoring dashboard.
- Push-delivered SMS delivery reports (a real gateway's own delivery-receipt
  webhook) don't exist — the mock gateway's `delayed`/`outage` modes
  simulate timing/failure behavior locally rather than via an inbound
  webhook, since there is no real gateway to call back from.
