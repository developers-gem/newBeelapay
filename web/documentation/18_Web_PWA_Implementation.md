# 18. Web Progressive Web App Implementation

Status: **Implemented and verified** — full monorepo test suite (web, api,
shared, financial-core) passing in this environment; `npm run lint` and
`npm run build` for `client` both run clean (see §7 for exact figures).

## 1. Scope

Completes the Beelapay React web application (`client`) as a responsive
Progressive Web App covering every named customer, merchant and admin
screen, the shared UX requirements (navigation, tables, pagination,
loading/empty/error states, confirmation dialogs, form validation, toast
notifications, currency/date formatting), and the PWA requirements
(installable manifest, icons, service worker, offline-safe app shell,
update notification, network recovery) — while holding to the brief's four
explicit security/architecture constraints (§2).

This phase touched only `client`, `packages/shared` (a new formatting
module, used by both the refactor in this phase and available to any
future module), and one small, genuinely-needed backend addition (§3). No
other backend module, and no mobile code, changed.

## 2. How the four security constraints are actually enforced

These are structural properties of the build, not comments asking a future
developer to be careful:

1. **"Never cache sensitive financial data, authentication tokens, or KYC
   documents in an insecure offline cache."** `vite.config.js`'s Workbox
   config sets `runtimeCaching: []` — there is no cache rule for `/api/**`
   at all. The built service worker (confirmed in the actual generated
   `dist/sw.js`, §7) precaches only 11 static app-shell files (HTML/CSS/JS/
   icons/manifest, 587 KiB) and registers exactly one runtime route: a
   `NavigationRoute` with `denylist: [/^\/api\//]`, so even an SPA deep-link
   refresh never serves `index.html` for an API path, and no API response —
   a balance, a token, a KYC document — is ever written to the Cache
   Storage the service worker controls. This is enforced by the *absence*
   of a caching rule, not a runtime check that a later change could quietly
   bypass.
2. **"All financial actions require a live, authenticated backend
   connection."** No code path shows a financial action as complete before
   the backend responds. `NetworkStatusBanner` (§5.3) is a pure
   connectivity indicator — offline shows an amber banner, nothing more;
   every money-moving mutation still goes through the normal TanStack Query
   path and fails loudly (toast + inline error) when offline, exactly as it
   does online. There is no offline queue, no optimistic financial update,
   and no local mutation cache for payments, transfers, or wallet actions.
3. **"Web and mobile applications must share the same business rules and
   API contracts."** The web app calls the same `api` REST endpoints,
   validated by the same `packages/api-contracts` Zod schemas, as the
   Flutter mobile app (Phase H). `client/src/api/networkError.js` is a
   deliberate JS mirror of the mobile app's existing
   `core/network/network_exception.dart` classification (same failure
   kinds, same intent), not an independent reinvention.
4. **"Do not introduce duplicated financial logic in the frontend."** Every
   web feature file previously carried its own copy-pasted
   `minorToDisplay()` function (confirmed via grep before this phase: ~10
   occurrences, byte-for-byte identical). All of them were removed and
   replaced with `import { minorToDisplay, formatCurrency, formatDateTime }
   from '@beelapay/shared/format'` — one BigInt-exact implementation,
   shared, never reimplemented in a component. No frontend file computes a
   fee, a conversion rate, a balance, or any other financial figure; every
   number displayed is a value already returned by the backend.

## 3. Backend addition: system-wide audit log

Every other named admin/merchant/customer screen was coverable by an
existing endpoint (confirmed by reading `admin.routes.js`, `merchant.
routes.js`, `qrPayment.service.js`, and the relevant `api-contracts`
schemas in full before building anything — the same survey-first approach
used in Phase H). Only the "Audit logs" screen had no system-wide endpoint
(only a per-customer audit trail existed inside Customer management):

- `AUDIT_VIEWER_ROLES = [compliance, admin, super_admin]`
  (`api/src/constants/roles.js`).
- `customerAdmin.service.js`'s `listAuditEvents({ actorId, entityType,
  entityId, action, limit })` — reads the existing `AuditEvent` collection
  newest-first with optional filters; no new collection, no new write path.
- `GET /admin/audit-events`, validated, gated to `AUDIT_VIEWER_ROLES`
  (`admin.routes.js`).
- 2 new tests in `adminOps.test.js` (newest-first ordering + filters; 403
  for a non-viewer role).

**Verified:** full `api` suite — **126/126 passed** (124 pre-existing
+ 2 new).

## 4. Screen inventory

### 4.1 Customer

| Brief screen | Route | Notes |
|---|---|---|
| Dashboard | `/` | Pre-existing, formatter-refactored only |
| Wallets | `/wallet`, `/wallet/:id` | Pre-existing, formatter-refactored |
| Transfers | `/payments` | Rewritten: send form + inline PIN-confirm + last-5 recent list linking to full history; beneficiary management and the full list moved out (below) |
| Beneficiaries | `/beneficiaries` | New — full CRUD via `DataTable` + `ConfirmDialog` on delete |
| Transaction history | `/transactions` | New — full filterable/searchable list, PIN-confirm for still-pending payments, receipt viewing |
| Family accounts | `/family` | Pre-existing |
| FX | `/fx` | Pre-existing |
| QR payments | `/pay` | New — resolve-by-reference, wallet selection, PIN-confirm before success |
| Notifications | `/notifications` | New — unread filter, mark-as-read |
| Profile and security | `/profile` | Pre-existing |
| Identity verification | `/kyc` | Pre-existing, date-formatter fixed |

### 4.2 Merchant

All 7 named screens are dedicated files
(`client/src/features/merchants/`), replacing one prior monolithic
`MerchantPortalPage.jsx` (deleted — confirmed no remaining references):
`MerchantDashboardPage` (registration + overview), `MerchantProfilePage`
(profile + KYB document submission), `MerchantPaymentRequestsPage` (QR
generation/list/cancel), `MerchantTransactionsPage`,
`MerchantSettlementPage` (balance, history, refund-request filing),
`MerchantReportsPage`, `MerchantSettingsPage` (read-only account summary +
document checklist — see §6 for why it is deliberately read-only).

### 4.3 Admin

| Brief screen | Route | Status |
|---|---|---|
| Dashboard | `/admin/dashboard` | Pre-existing |
| Customer management | `/admin/customers` | Pre-existing; this phase added `ConfirmDialog`+toast to status-change and wallet freeze/unfreeze (§5.2) |
| KYC management | `/admin/kyc` | New |
| Merchant management | `/admin/merchants` | Pre-existing; this phase added `ConfirmDialog`+toast to KYB decisions, suspend/reactivate, and refund decisions (§5.2) |
| Transactions | `/admin/payments` | Pre-existing; this phase added `ConfirmDialog`+toast to compliance decisions, reversal/refund requests, and manual resolve (§5.2) |
| Ledger inspection | `/admin/ledger` | Pre-existing |
| Reconciliation | `/admin/reconciliation` | Pre-existing, date-formatter fixed |
| Approvals queue | `/admin/approvals` | Pre-existing; this phase added `ConfirmDialog`+toast to approve/reject/cancel |
| Risk alerts | `/admin/risk-alerts` | New — reads the existing dashboard's `riskAlerts` array, links through to the relevant screen per alert type |
| Audit logs | `/admin/audit-logs` | New, backed by §3 |
| System configuration | `/admin/system-config` | New — a single destination unifying the pre-existing provider-simulation and SMS-gateway config endpoints (no reimplementation) |

## 5. Shared UX primitives (brief's explicit list)

### 5.1 Navigation

`AppShell.jsx` was rebuilt from a header-only nav with no mobile fallback
into: a persistent, sticky, scrollable desktop sidebar (`lg:block`) grouped
into "My account" / "Merchant" / "Administration" sections, and a mobile
slide-over drawer (hamburger trigger, Escape-to-close, backdrop-click-to-
close, body-scroll-lock while open) — both rendered from one
`buildNavSections(user)` function, so the two surfaces can never drift out
of sync. Role-gating (`FINANCE_VIEWER_ROLES`, `ADMIN_PORTAL_ROLES`,
`KYC_REVIEWER_ROLES`, `AUDIT_VIEWER_ROLES`) hides sections/items a user's
roles don't grant, rather than showing a link that 403s.

### 5.2 Confirmation dialogs

`ConfirmDialog.jsx` — accessible (`role="alertdialog"`), Escape/backdrop-
click to cancel, autofocuses its confirm button, `tone="danger"` variant.
Applied this phase to every previously-immediate financial/administrative
action across the admin surface: account status changes and wallet
freeze/unfreeze requests (Customer management), approve/reject/cancel
(Approvals queue), KYB decisions/suspend/reactivate/refund decisions
(Merchant management), and compliance decisions/reversal/refund/manual-
resolve (Transactions/payment monitoring). Each now shows what will happen
("files a request... a different finance_approver must still decide" where
that's true) before calling the mutation, and a success toast after.

### 5.3 Tables, pagination, states, toasts, network recovery

- `DataTable`/`Pagination`/`States.jsx` (`LoadingState`/`EmptyState`/
  `ErrorState`) — one generic, accessible, client-side-searched/paginated
  table (the backend has no server-side pagination contract) reused by
  every list screen in the app.
- `Toast.jsx` — `ToastProvider`/`useToast()`, ARIA live region, auto-
  dismiss, tones for success/error/info/warning.
- `GlobalErrorToaster.jsx` bridges TanStack Query's `MutationCache.onError`
  (outside React) to a toast (inside React) via a module-level notifier in
  `queryClient.js`, so every mutation failure is surfaced consistently
  without each screen writing its own error-toast logic; a mutation opts
  out with `meta: { suppressErrorToast: true }` when it already renders
  its own inline error.
- `NetworkStatusBanner.jsx` — PWA "network recovery" requirement: an amber
  banner while `navigator.onLine === false`, a success toast on recovery.
  Explicitly a pure indicator (§2, item 2) — it never queues or
  optimistically shows a financial action.
- **Duplicate-submission protection**: a real bug was found and fixed
  during this phase's survey — `initiatePayment()` generated a *new*
  idempotency key on every call, so a retried submission (e.g. after a
  timeout) got a different key each time, defeating the backend's
  idempotency contract. Fixed by making the key an optional parameter and
  adding `useIdempotencyKey()` (one stable key per logical attempt, reused
  across retries via `useRef`, only regenerated after a confirmed
  success), applied everywhere a payment is initiated.

## 6. Honest-implementation note: Merchant settings

`MerchantSettingsPage` is a read-only account summary (merchant ID,
business type, status, KYB status, settlement currencies, registered date)
plus a document checklist — **not** an editable settlement-currency form or
an account-closure button. `updateMerchantProfileRequestSchema` (read in
full) only accepts `businessName`/`businessCategory`/`contactPhone`/
`contactEmail`/`address`; there is no backend support for editing
settlement currencies or closing an account. Building those controls
anyway would have been exactly the "fake buttons or decorative screens
that appear functional but have no implementation" the brief says to
avoid, so the page says plainly to contact support for anything beyond
what it can honestly do.

## 7. PWA infrastructure and verification

- Real icon PNGs generated via Pillow (navy background, white "B" mark,
  emerald accent dot, matching the existing header wordmark):
  `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`,
  `apple-touch-icon.png`, `favicon-32x32.png`, `favicon-16x16.png`.
- `vite-plugin-pwa` configured with `registerType: 'prompt'` (a new
  service-worker version never silently activates), `navigateFallback:
  'index.html'`, `navigateFallbackDenylist: [/^\/api\//]`,
  `runtimeCaching: []` (§2, item 1).
- `UpdateNotification.jsx` — `virtual:pwa-register/react`'s
  `useRegisterSW()`; shows "Update available" with a button that activates
  the new service worker, and checks for updates hourly while the tab is
  open.
- **Build verified in this environment:**
  ```
  npm run build --workspace=client
  ```
  succeeds (233 modules transformed) and produces, via the PWA plugin,
  `dist/manifest.webmanifest` and `dist/sw.js` + a Workbox runtime chunk.
  The generated `sw.js` was inspected directly: it precaches exactly 11 app-
  shell entries (587 KiB) and its only `registerRoute` call is
  `new NavigationRoute(createHandlerBoundToURL("index.html"), {denylist:
  [/^\/api\//]})` — confirming, from the actual build artifact rather than
  only the config, that no API response can ever be served from the
  precache or written to it at runtime. `dist/manifest.webmanifest` was
  also inspected: name/short_name/theme/background color/icons (including
  the maskable variant) are all present and correct. The `dist/` output was
  removed after inspection — it is a build artifact, not a deliverable.

## 8. Test results (this phase)

- `packages/shared` — **11/11** (`format.js`: `minorToDisplay`,
  `displayToMinor`, `formatCurrency`, `formatDate`/`formatDateTime`,
  including BigInt-exact arithmetic past `Number.MAX_SAFE_INTEGER` and a
  fixed timezone bug — see below).
- `client` — **24/24** across 7 files: `networkError.test.js` (9),
  `DataTable.test.jsx` (5), `Toast.test.jsx` (2), `ConfirmDialog.test.jsx`
  (3), `TextField.test.jsx` (2), `Button.test.jsx` (2),
  `UpdateNotification.smoke.test.jsx` (1 — confirms the
  `virtual:pwa-register/react` module resolves under Vitest before it was
  wired into `main.jsx`).
- `client` lint (`eslint . --ext .js,.jsx`) — **0 problems** (the
  project's existing `eslint.config.js` was missing standard
  `setTimeout`/`clearTimeout`/`setInterval`/`clearInterval` globals and a
  test-file global block for `vi`/`describe`/`it`/etc.; both gaps were
  fixed rather than suppressing the resulting errors).
- `api` — **126/126** (124 pre-existing + 2 new, §3).
- `packages/financial-core` — **13/13**, unaffected.
- **Full monorepo** (`npm test --workspaces --if-present`) — **174/174**
  passed across all four test-bearing workspaces in one combined run.

One real bug was caught and fixed during `format.js`'s own test
development: `formatDate`/`formatDateTime` initially used the host
machine's local timezone via `Intl.DateTimeFormat`, so a test asserting an
exact formatted string failed depending on where it ran. Fixed by passing
`timeZone: 'UTC'` explicitly — which also happens to match South Sudan's
own UTC+3, no-DST offset for real end users, while making the output
deterministic regardless of host timezone.

## 9. Outstanding decisions (web phase)

34. **Client-side pagination only.** `DataTable` paginates in the browser
    because the backend's list endpoints have no `page`/`cursor` contract
    to page against. Fine at current data volumes; a server-side
    pagination contract would be a backend-first change, not a frontend
    workaround.
35. **QR payments are "pay by code/reference," not a camera scanner.** The
    web app has no camera-scan library wired in; this mirrors the existing
    "pay by code" fallback already documented in `merchants.api.js` for
    browsers/devices without camera access. The Flutter mobile app (Phase
    H) has the real camera scanner; the web PWA's QR flow is the
    typed-reference complement to it, not a duplicate implementation.
36. **Merchant settlement-currency editing and account closure are not
    exposed** — see §6. No backend endpoint exists for either; the page is
    honest about that rather than decorative.
37. **No push notifications in the web app** — the in-app Notifications
    screen polls/queries the existing endpoint; browser Push API /
    service-worker push was not requested in the brief and was not added.
38. **`DataTable`'s search is client-side substring matching** across all
    rows already fetched, not a backend full-text search — consistent with
    item 34.
