# Mobile and Web Application Structure
## Beelapay South Sudan MVP — Phase 1

## 1. Web application (React.js + Tailwind, responsive PWA) — P0

### 1.1 Applications
Two distinct React builds sharing a component library:
- **Customer/Merchant web app** (PWA) — registration, wallet, transfers, payments, merchant dashboard (role-gated views within one app, or a route-split bundle — a build decision, not an architectural one, left to implementation).
- **Admin/Operations portal** — compliance case queue, reconciliation console, account controls, country configuration — separate deployable, separate authentication realm from the customer app (stricter session policy, mandatory MFA).

### 1.2 Structure (illustrative)
```
/src
  /app            (routing, providers, layout shells)
  /features
    /auth
    /onboarding-kyc
    /wallet
    /transfers
    /fx
    /merchant
    /bills
    /beneficiaries
    /notifications
  /admin-features   (admin portal only)
    /compliance-cases
    /reconciliation
    /account-controls
    /country-config
  /components       (shared, Tailwind-styled, reusable)
  /api              (typed REST client, one module per API domain from the Endpoint Catalogue)
  /hooks
  /lib              (validation schemas mirrored from backend Zod schemas where useful client-side)
```

### 1.3 PWA requirements (P0)
- Installable (manifest + service worker), offline shell for low-connectivity South Sudan network conditions (full offline transaction queuing is **P1**, not promised at MVP — queuing a money-moving action offline risks silent duplication and is deferred until the idempotency/retry story is proven online first).
- Responsive layout breakpoints covering common low/mid-tier Android browser viewports, not just desktop.

## 2. Mobile application (Flutter/Dart, Android + iOS) — P0

### 2.1 Structure (illustrative)
```
/lib
  /core            (API client, secure storage wrapper, JWT session manager)
  /features
    /auth
    /onboarding_kyc   (camera/document upload -> signed-URL upload flow)
    /wallet
    /transfers
    /fx
    /merchant_pay      (QR scan)
    /bills
    /beneficiaries
    /notifications     (push registration, deep-link handling)
  /widgets           (shared design-system widgets)
  /l10n              (localization scaffolding — single language at MVP, structured for more)
```

### 2.2 Platform requirements (P0)
- Secure token storage via platform keystore/keychain, never shared preferences/plaintext.
- Camera/document upload flow uploads directly to private object storage via a short-lived signed URL obtained from the backend — the app never handles long-lived storage credentials.
- Push notifications (FCM/APNs) for transaction confirmations, KYC status changes, security alerts.
- Deep linking for: payment-request links, KYC-continuation links, password/PIN-reset links.
- Explicit degraded-connectivity handling: every money-moving screen shows a clear "pending/unconfirmed" state rather than assuming success, consistent with the backend's idempotent-retry design.

## 3. Merchant portal

- Can ship as a role-gated section of the customer/merchant web app (Section 1.1) at MVP scope — a dedicated merchant-only application is a **P1** consideration once merchant volume justifies a separate experience.

## 4. Shared design-system discipline

Both the web and Flutter apps consume the same visual language (spacing, color, type scale) defined once and implemented twice (Tailwind config for web; a Flutter theme for mobile) rather than two independently-drifting style systems — reduces QA surface and keeps the "fintech UX, accessibility, localization" effort (already budgeted under the UI/UX Designer role in the approved estimate) usable across both platforms.
