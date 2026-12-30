# 15 — M10 Administration & Financial Operations Platform: Implementation Record

**Status:** Implemented, tested, documented. Per the module brief's
instruction ("Do not proceed with the next module until this module is
implemented, tested and documented"), this phase builds directly on the
completed M01-M09 foundations and does not change financial-core's exported
surface — every controlled money-movement operation still runs through the
existing M05/M07 service functions (`ledgerAdminService`, `paymentService`,
`merchantService`, `refundRequestService`); M10 adds an authorization and
audit layer in front of them, not a second implementation.

**Scope (Phase G brief, admin-portal half):** Dashboard, customer
management, merchant management additions, financial-operations surfacing,
role-based access control with maker-checker approval, and audit/masking.
Module M11 (Reconciliation) is documented separately in
`16_M11_Reconciliation_Implementation.md`.

---

## 1. Roles and access control

### 1.1 Role catalog (`api/src/constants/roles.js`)

Twelve roles exist in total. Five are customer/merchant-facing, carried over
from earlier phases (`CUSTOMER, MASTER, ATTACHED, MERCHANT, AGENT`). The
brief's seven **admin-portal roles** are new or newly formalized for M10:

| Role | Brief name |
|---|---|
| `SUPER_ADMIN` | Super administrator |
| `ADMIN` | System administrator |
| `FINANCE_OPERATOR` | Finance operator |
| `FINANCE_APPROVER` | Finance approver |
| `COMPLIANCE` | Compliance officer |
| `SUPPORT` | Customer support |
| `MERCHANT_OPERATOR` | Merchant operator |

`ADMIN_PORTAL_ROLES` groups all seven. Finer-grained role groups gate
individual route families rather than reusing one blanket admin check,
matching the brief's instruction to create *distinct* permissions per role:

| Group | Members | Purpose |
|---|---|---|
| `KYC_REVIEWER_ROLES` | compliance, admin, super_admin | Identity KYC case decisions + restricted document listing |
| `MERCHANT_REVIEWER_ROLES` | compliance, merchant_operator, admin, super_admin | Merchant KYB review, merchant transaction/settlement/balance read |
| `ACCOUNT_STATUS_MANAGER_ROLES` | support, admin, super_admin | Customer account status changes (freeze/unfreeze account, not wallet) |
| `LEDGER_VIEWER_ROLES` | finance_operator, finance_approver, compliance, admin, super_admin | Read-only ledger/payment/dashboard/reconciliation access |
| `FINANCE_OPERATOR_ROLES` | finance_operator, admin, super_admin | "Maker" — can file but never alone complete a sensitive operation |
| `FINANCE_APPROVER_ROLES` | finance_approver, admin, super_admin | "Checker" — can decide a pending approval |

`admin` and `super_admin` sit in nearly every group by design (the brief's
two top roles retain broad operational reach), but **cannot bypass
maker-checker** — see §1.2. No role outside these groups (customer,
merchant, agent, master, attached) can reach any `/admin/*` route; every
route is additionally gated by `requireAuth` + `requireRole(...)`.

### 1.2 Maker-checker ("four-eyes") approval

The brief: *"Implement maker-checker approval for sensitive financial
operations. No administrator should be able to silently alter posted ledger
records."* Five operations are maker-checker-gated
(`constants/approvals.js#APPROVAL_TYPE`):

- `LEDGER_TRANSACTION_REVERSAL` — reverse a posted ledger transaction
- `PAYMENT_REVERSAL` — reverse a settled payment
- `PAYMENT_REFUND` — refund a settled payment
- `WALLET_FREEZE` / `WALLET_UNFREEZE` — override a wallet's operational state
- `MERCHANT_REFUND_REQUEST_APPROVAL` — a finance operator endorsing a
  merchant-filed refund request (M08) through to execution

These are deliberately the only five. KYC/KYB decisions, dead-letter
recovery, provider-config changes, account-status changes (distinct from
wallet freeze) and merchant suspension remain single-step, because none of
them directly reposts or reverses money already recorded in the ledger —
the brief's "silently alter posted ledger records" concern does not apply
to them, and gating them too would slow down routine, reversible
administrative work for no additional safety.

**Flow:**

1. A `FINANCE_OPERATOR_ROLES` caller hits the operation's existing endpoint
   (e.g. `POST /admin/ledger/transactions/:id/reverse`). Instead of
   executing immediately, the route calls
   `approvalService.createApprovalRequest({type, entityId, payload, reason}, ctx)`,
   which runs that type's registered `precheck(entityId, ctx)` synchronously
   (e.g. rejecting a reversal of a non-settled payment immediately with
   409) and then persists a `pending` `ApprovalRequest`. The route returns
   **202 Accepted** with the created request.
2. A **different** `FINANCE_APPROVER_ROLES** caller calls
   `POST /admin/approvals/:id/decision` with `{decision: 'approve'|'reject'}`.
   - **Reject** is terminal: status → `rejected`, no execution, no-op from
     then on.
   - **Approve** invokes the type's registered `execute(entityId, payload, ctx)`
     — the exact pre-existing service function the brief-named operation
     always ran (`ledgerAdminService.reverseTransaction`,
     `paymentService.adminReversePayment`/`adminRefundPayment`,
     `ledgerAdminService.freezeWallet`/`unfreezeWallet`,
     `refundRequestService` completion) — inside a try/catch. On failure,
     `lastExecutionError` is recorded and the request **stays pending**
     (re-thrown to the caller) rather than silently becoming
     `approved`-but-broken. On success, status → `approved` with a
     `resultSummary` snapshot of what happened.
3. **Hard rule, enforced by direct string comparison in
   `decideApprovalRequest`:** the maker and checker can never be the same
   user id — not even for `admin`/`super_admin` acting on their own
   request. A maker may `POST /admin/approvals/:id/cancel` their own
   still-pending request (a cancellation is not a decision), but cannot
   approve or reject it.

**Registration without circular imports:** `approval.service.js` exposes
`registerPrecheck(type, fn)` / `registerExecutor(type, fn)`. Each owning
service (e.g. `refundRequest.service.js` for
`MERCHANT_REFUND_REQUEST_APPROVAL`) calls these at module load time to
self-register its precheck/executor, so `approval.service.js` never
statically imports the services it approves — avoiding a dependency cycle.

**Refund-request status extension:** `REFUND_REQUEST_STATUS` gained
`PENDING_APPROVAL` (between `PENDING` and `APPROVED`). A finance operator's
"approve" decision on a merchant-filed refund request now only moves the
request to `PENDING_APPROVAL` and files an `ApprovalRequest` — the response
includes `approvalRequestId`. Only a separate finance approver's approval
actually calls `paymentService.adminRefundPayment` and flips the request to
`APPROVED`. Rejecting a refund request remains single-step (declining to
refund carries no reversal risk).

### 1.3 Approvals queue endpoints

| Method & path | Roles | Purpose |
|---|---|---|
| `GET /admin/approvals` | LEDGER_VIEWER | List, filterable by `status`/`type` |
| `GET /admin/approvals/:id` | LEDGER_VIEWER | Inspect one request |
| `POST /admin/approvals/:id/decision` | FINANCE_APPROVER | Approve or reject |
| `POST /admin/approvals/:id/cancel` | FINANCE_OPERATOR, FINANCE_APPROVER | Maker cancels own pending request |

---

## 2. Audit trail

Brief: *"Record: User. Role. Action. Timestamp. IP address where available.
Entity affected. Previous and new permitted values. Approval details."*

`AuditEvent` (pre-existing from M01, extended this phase) now additionally
carries:

- `ipAddress` — the requesting IP (`req.ip`), when available.
- `approval` sub-document — `{approvalRequestId, decision, decidedByUserId, decidedAt}`,
  populated only on audit events emitted from an approval decision, linking
  an executed change back to who authorized it and when.

`recordAudit()`'s signature is backward-compatible: the two new fields
(`ipAddress = null, approval = null`) are optional trailing parameters, so
every pre-existing call site from M01-M09 continues to work unchanged. A
`ctxFrom(req) = {actor: req.user, correlationId: req.correlationId, ipAddress: req.ip}`
helper in `admin.routes.js` is used on the M10-touched route handlers to
thread the IP address through; this was **not** retrofitted onto every
existing M01-M09 audit call site in this pass — a scope decision documented
here rather than silently left incomplete. Existing audit events already
carry user, role (from the actor snapshot), action (the event type),
timestamp (`createdAt`), entity affected, and previous/new values from
earlier phases.

Audit history is exposed per-customer via
`GET /admin/customers/:userId/audit-history` (paginated: `limit`/`before`,
`LEDGER_VIEWER_ROLES`/`ACCOUNT_STATUS_MANAGER_ROLES`), reusing the existing
`AuditEvent.find` query path rather than building a parallel report store.
Brief item "Build reporting exports with role-based access" is satisfied by
this endpoint plus the per-provider reconciliation report (M11, §16) —
both are role-gated reads returning structured JSON an operator's own
tooling can export; no separate file-export pipeline was built, since
nothing in the brief calls for a specific export file format and the data
is already machine-readable through the existing role-gated API surface.

---

## 3. Masking (`api/src/utils/mask.js`)

Brief: *"Ensure sensitive financial and identity data is masked according
to permissions."* A single entry point, `maskForRole(obj, actorRoles)`,
drives every admin-facing read that can expose customer PII or financial
identifiers:

- `FIELD_POLICY` is a table from field name to the list of roles allowed to
  see it unmasked: `phone: [compliance, support, merchant_operator]`,
  `email: [compliance, support]`, `legalName: [compliance, support,
  finance_operator, finance_approver, merchant_operator]`,
  `documentNumber: [compliance]`, and similarly scoped entries for
  `walletId`/`accountNumber`.
- `FULL_TRUST_ROLES = [admin, super_admin]` always see every field
  unmasked — the brief's two top roles are trusted with full visibility,
  consistent with their broad `LEDGER_VIEWER_ROLES`/`ACCOUNT_STATUS_MANAGER_ROLES`
  membership.
- `maskForRole` only masks fields it has a declared policy for and that are
  actually present on the object; anything else (e.g. non-PII operational
  fields) passes through untouched. This keeps the function safe to call
  generically across differently-shaped response objects rather than
  requiring a bespoke masking function per endpoint.

This is distinct from — and narrower than — *route-level* RBAC: a field
can be in a role's masking allow-list (meaning that role, if it reaches
this data through some endpoint, sees it unmasked) while the *route* that
serves the full customer profile is still gated to a different, narrower
role group. For example, `merchant_operator` appears in `FIELD_POLICY`'s
`phone`/`legalName` allow-lists (relevant when a customer's details are
embedded in a merchant-facing view), but `GET /admin/customers/:userId`
itself is gated to `LEDGER_VIEWER_ROLES`/`ACCOUNT_STATUS_MANAGER_ROLES`,
which does not include `merchant_operator` — that caller gets `403`, not a
masked profile. This distinction is deliberately tested (see §6).

---

## 4. Dashboard (`GET /admin/dashboard`)

Role gate: `LEDGER_VIEWER_ROLES` ∪ `ACCOUNT_STATUS_MANAGER_ROLES` (every
brief-named admin-portal role except `merchant_operator`, which has no
dashboard need and stays scoped to merchant review).

`customerAdminService.getDashboardMetrics()` computes, in application code
over `User.find({})`, `Wallet.find({})`, `Payment.find({})`,
`Merchant.find({})` (the test fakes have no `aggregate()` support, so this
intentionally avoids a Mongo aggregation pipeline the fakes couldn't
exercise — a real Mongo deployment could optimize this with `$facet`/
`$group` without changing the response shape):

```jsonc
{
  "customers": { "total": 0, "active": 0 },
  "wallets": { "active": 0, "currencyDistribution": { "SSP": 0, "USD": 0 } },
  "kyc": { "pending": 0, "approved": 0 },
  "transactions": {
    "totalVolumeMinorByCurrency": { "SSP": 0 },
    "successful": 0,
    "failed": 0,
    "trend": [{ "date": "2026-12-14", "count": 0, "volumeMinorByCurrency": {} }]
  },
  "merchants": { "total": 0, "active": 0 },
  "riskAlerts": [{ "type": "payment_under_review", "entityType": "payment", "entityId": "…", "since": "…" }]
}
```

`trend` covers the last 14 days. `riskAlerts` reuses existing M07
compliance-review state (payments `under_review`) plus merchants stuck in
KYB `under_review` for more than `RISK_STALE_DAYS = 7` days and wallets
frozen for more than 7 days — all signals that already exist in the data
model; no new "risk scoring" subsystem was introduced, since the brief
lists risk alerts as a dashboard item, not a separate risk-engine module.

---

## 5. Customer management (`customerAdminService`)

| Method & path | Roles | Notes |
|---|---|---|
| `GET /admin/customers?q=&status=&kycStatus=&limit=` | LEDGER_VIEWER, ACCOUNT_STATUS_MANAGER | `searchCustomers` |
| `GET /admin/customers/:userId` | LEDGER_VIEWER, ACCOUNT_STATUS_MANAGER | `getCustomerProfile`, masked via `maskForRole` over `publicProfile()` (reused from `auth.service.js`, not reimplemented) |
| `GET /admin/customers/:userId/documents` | KYC_REVIEWER | Restricted listing only — see below |
| `GET /admin/customers/:userId/audit-history?limit=&before=` | LEDGER_VIEWER, ACCOUNT_STATUS_MANAGER | `getCustomerAuditHistory` |
| `POST /admin/users/:userId/status` | ACCOUNT_STATUS_MANAGER | Pre-existing (M01) freeze/unfreeze **account**, single-step — distinct from the maker-checker-gated **wallet** freeze/unfreeze below |
| `POST /admin/wallets/:walletId/freeze` / `/unfreeze` | FINANCE_OPERATOR (maker) | Maker-checker-gated — see §1.2 |

**"Review customer documents with restricted access"** (brief) is
satisfied by a narrower gate than the general customer-profile read:
`GET /admin/customers/:userId/documents` is `KYC_REVIEWER_ROLES`-only
(compliance/admin/super_admin), a thin wrapper over the pre-existing
`kyc.service.js#listDocuments`. The actual restricted document *bytes* are
never duplicated into a second storage/serving path — they still flow
through the pre-existing, already-reviewer-gated
`GET /kyc/documents/:id/access-token` (returns a short-lived signed token)
+ `GET /documents/raw?key=&token=` flow built in M02, reused as-is.

---

## 6. Merchant management additions (`merchant.service.js`)

Building on M08's existing merchant CRUD/KYB/status/refund-request surface,
this phase adds the brief's "View merchant transactions. View settlement
records":

| Method & path | Roles |
|---|---|
| `GET /admin/merchants/:id/transactions?status=` | MERCHANT_REVIEWER |
| `GET /admin/merchants/:id/settlements` | MERCHANT_REVIEWER |
| `GET /admin/merchants/:id/balance?currency=` | MERCHANT_REVIEWER |

All three are read-only wrappers (`adminListTransactions`,
`adminListSettlements` — delegates to the transactions list filtered to
`status: SETTLED`, `adminGetSettlementBalance`) over the merchant's existing
M08 payment history and ledger-only `MERCHANT_SETTLEMENT:<id>:<currency>`
account (no ownership check — `loadMerchantOr404` loads by id alone, since
these are admin routes, not the merchant's own portal).

---

## 7. Testing

Existing suites touched by the maker-checker rework
(`tests/financialCore.test.js`, `tests/payments.test.js`,
`tests/merchants.test.js`) were updated to exercise the two-step flow with
two distinct role tokens (finance_operator as maker, finance_approver as
checker) instead of asserting immediate execution — all now pass.

A new file, `tests/adminOps.test.js`, covers M10 specifically:

- **Dashboard** — aggregate shape; role gating (merchant_operator and
  customer forbidden; support/finance_operator allowed).
- **Customer management** — search; masking per role (compliance/support
  see phone+email unmasked; finance_operator sees phone/email masked but
  legalName unmasked; merchant_operator gets 403 on the profile route
  entirely, per the masking-allow-list-vs-route-gate distinction in §3);
  restricted documents only for KYC_REVIEWER_ROLES; audit history.
- **Access control boundaries across the 7 admin-portal roles** — merchant
  management gated to MERCHANT_REVIEWER_ROLES; maker-checker self-approval
  blocked even for `admin`; a wrong-role decision attempt blocked; a
  different finance_approver succeeds; a maker can cancel their own
  pending request.

Full backend suite: **122/122 tests passing**, lint clean
(`npx eslint . --ext .js`, 0 problems).

See `16_M11_Reconciliation_Implementation.md` §6 for reconciliation-specific
test coverage (also inside `adminOps.test.js`).

---

## 8. Web UI (`client`)

Four new pages were added, plus edits to the three existing admin pages to
reflect the maker-checker rework and corrected role gates:

- **`AdminDashboardPage.jsx`** — `StatCard` grid + settled-volume-by-currency,
  wallet-currency-distribution, 14-day trend, and risk-alerts tables.
- **`AdminCustomersPage.jsx`** — search, masked profile detail, account-status
  change, per-wallet freeze/unfreeze request (maker-checker), restricted
  document access-link retrieval, audit history.
- **`ApprovalsQueuePage.jsx`** — status-filterable approvals table; decide
  (approve/reject) and cancel actions; hides decide buttons and shows an
  explanatory message when the viewer is the request's own maker
  (`String(r.requestedByUserId) === String(user?.id)` — `user` here is the
  `publicProfile(user)` shape from `AuthContext`, which has `.id`, not a raw
  JWT's `.sub`).
- **`AdminReconciliationPage.jsx`** — see doc 16, §7.

`AdminLedgerPage.jsx` and `AdminPaymentsPage.jsx` had their `VIEWER_ROLES`
extended to include `finance_approver` and their reverse/refund buttons
relabeled "Request reversal"/"Request refund" with a success message
surfacing the filed approval-request id. `AdminMerchantsPage.jsx` had a
real access-control bug fixed during this pass: its role constants
(`KYC_REVIEWER_ROLES`, `LEDGER_VIEWER_ROLES`) had drifted from the server's
actual `MERCHANT_REVIEWER_ROLES` gate (which now also includes
`merchant_operator`), and its top-level page gate (`if (!canView)`) would
have shown a `merchant_operator` user — who has real server-side access —
a "no access" page. Both were corrected; the page also gained a "View
financials" toggle per merchant row (settlement balance, last 5
transactions, settlement count) and the refund-request decision button was
relabeled "Endorse (sends to Approvals queue)" to reflect that it now only
files the maker-checker request rather than completing the refund.

Role gates in the web app are presentation-layer conveniences (hide a
button/page a user can't use) — they do not themselves enforce anything;
the server-side `requireRole(...)` checks in `admin.routes.js` are the
actual authorization boundary, and the web-side constants were audited
against them during this pass specifically to eliminate drift.

Verified: `npx eslint . --ext .js,.jsx` → 0 problems; `npx vitest run` →
4/4 existing component tests pass; `npx vite build` → succeeds.
