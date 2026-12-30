# 10 — M01/M02 Identity, Authentication & KYC/Compliance: Implementation Record

**Status:** Implemented, tested, documented. Per the module brief's instruction
("Do not proceed with the next module until this module is implemented,
tested and documented"), no work has begun on any module beyond M01/M02.

**Scope:** Module M01 (Identity & Customer Management) and Module M02
(KYC/KYB & Compliance — MVP foundations), as specified in
`02_MVP_Functional_Specification.md` and refined by the identity/KYC
implementation brief. Backend (Node/Express/Mongoose), web (React) and
mobile (Flutter — see the verification caveat in `../mobile/README.md`)
are all covered.

---

## 1. What was built

### 1.1 Customer capabilities (brief items 1–14)

| # | Capability | Endpoint(s) | Notes |
|---|---|---|---|
| 1 | Registration by mobile number | `POST /auth/register` | Creates the account in `pending` status, sends a registration OTP. No session is issued until the OTP is verified. |
| 2 | Email registration where applicable | `POST /auth/register` (`email` optional) | Uniqueness enforced on both phone and email. |
| 3 | OTP verification | `POST /auth/otp/request`, `POST /auth/otp/verify` | 6-digit numeric code, bcrypt-hashed at rest, TTL + max-attempts + resend-cooldown. |
| 4 | Secure login/logout | `POST /auth/login`, `POST /auth/logout` | Logout revokes the current refresh-token family server-side (not just a client-side token discard). |
| 5 | JWT access tokens | all authenticated endpoints | Short-lived (`JWT_ACCESS_TTL`, default 15m), signed with `JWT_ACCESS_SECRET`. |
| 6 | Refresh-token rotation | `POST /auth/refresh` | Each refresh issues a new token and revokes the old one. |
| 7 | Refresh-token reuse detection | `POST /auth/refresh` | Presenting an already-rotated token revokes the entire token family, forcing re-authentication everywhere. |
| 8 | Forgot-password / recovery | `POST /auth/forgot-password`, `POST /auth/reset-password` | Never reveals whether a phone number is registered. A successful reset revokes every existing session. |
| 9 | Transaction PIN | `POST /auth/pin`, `POST /auth/pin/verify` | Separate bcrypt hash and lockout counters from the login password. Replacing an existing PIN requires the current PIN, or a `pin_reset` code sent to the registered phone. |
| 10 | Profile management | `GET /me`, `PATCH /me` | Legal name, email, preferred language. |
| 11 | Device/session management | `GET /me/devices`, `DELETE /me/devices/:id` | Revoking a device also revokes every refresh token issued to it. |
| 12 | Account status management | `POST /admin/users/:userId/status` | Restricted to `support`/`admin`/`super_admin`. |
| 13 | Consent management | `GET /me/consents`, `POST /me/consents` | One record per consent type; granting/revoking updates in place. |
| 14 | KYC submission + status | `POST /kyc/documents`, `POST /kyc/submit`, `GET /kyc/status` | See Section 2. |

### 1.2 KYC workflow (brief's exact 8 states)

```
not_submitted → draft ─┐
       │                ├→ submitted → under_review ─┬→ approved → suspended
       └────────────────┘                             ├→ additional_info_required → submitted
                                                       └→ rejected → submitted (resubmission)
                                              suspended → under_review
```

Implemented exactly as `KYC_TRANSITIONS` in `api/src/constants/status.js` —
every transition is checked against this adjacency map; an invalid transition
returns `409 Conflict` rather than silently succeeding.

**Flow:** a customer uploads documents (`POST /kyc/documents`, private
storage — see Section 4), then submits a set of document ids
(`POST /kyc/submit`). The case moves `submitted → under_review` and is
immediately routed to the identity-verification provider adapter. Per the
brief's explicit instruction ("Do not invent live KYC provider integrations.
Implement a sandbox verification provider."), the only provider wired up is
`SandboxIdentityVerificationProvider`
(`api/src/services/identityVerification/`), which:

- **Never auto-approves.** If a government ID and a selfie are both present,
  the outcome is `manual_review` and the case stays at `under_review` for a
  human compliance officer to decide via `POST /admin/kyc/cases/:userId/decision`.
- Auto-**rejects** only the objectively-checkable case of a missing required
  document (no ID, or no selfie), with the specific reason recorded in
  `reviewerNotes`.

The adapter is built behind `IdentityVerificationProvider`
(`verify({ caseId, documents })`), with the concrete implementation chosen in
one place (`services/identityVerification/index.js`) — swapping in a real
vendor later is a one-line change there, with no changes needed anywhere else
in the codebase.

### 1.3 Roles (brief's exact 10 roles)

`customer`, `master`, `attached`, `merchant`, `agent`, `support`,
`compliance`, `finance_operator`, `admin`, `super_admin` — declared once in
`api/src/constants/roles.js` (`ROLES`), with named groups
(`KYC_REVIEWER_ROLES`, `ACCOUNT_STATUS_MANAGER_ROLES`) used by the two
role-gated admin routes. New customers register as `customer`; the other 9
roles are assumed to be provisioned out-of-band by an operator (there is no
self-service "become an admin" endpoint) — this is reflected in the test
suite, which mints a JWT directly for a synthetic staff actor rather than
registering one through the public API.

| Route | Allowed roles |
|---|---|
| `GET /admin/kyc/cases` | `compliance`, `admin`, `super_admin` |
| `POST /admin/kyc/cases/:userId/decision` | `compliance`, `admin`, `super_admin` |
| `POST /admin/users/:userId/status` | `support`, `admin`, `super_admin` |
| `GET /kyc/documents/:id/access-token` | document owner, **or** `compliance`/`admin`/`super_admin` |

Enforced by the existing declarative `requireRole(...roles)` middleware
(`api/src/middleware/rbac.js`), unchanged from the Phase B foundations —
this module only adds the role list and the routes that use it.

---

## 2. Data model (new in this module)

| Collection | Purpose |
|---|---|
| `User` (extended) | Added `email`, `phoneVerified`/`emailVerified`, `pinHash` (+ lockout fields), `failedLoginAttempts`/`loginLockedUntil`, `kycStatus`, `roles`, `consents[]`. |
| `RefreshToken` (extended) | Added `deviceId`, `userAgent`, `ip`, `revokedReason` — one record is one session, tied to one device. |
| `Device` | One per `(userId, fingerprint)` — fingerprint is a client-generated, locally-persisted id (web: `localStorage`; mobile: platform secure storage), never a tracking fingerprint. |
| `Otp` | `codeHash` (bcrypt), `purpose`, `attempts`/`maxAttempts`, `consumed`, `expiresAt`. |
| `IdentityDocument` | `storageKey` only — file bytes never touch MongoDB. |
| `KycCase` | One per customer; `status`, `history[]` (audit trail of every transition), `providerRef`/`providerResult`. |
| `AuditEvent` | Append-only; every sensitive action writes one record via a single `recordAudit()` entry point (Section 3). |

---

## 3. Security controls (brief's explicit list)

| Control | Implementation |
|---|---|
| Password hashing | bcrypt, 12 rounds (`auth.service.js`). |
| OTP expiry and attempt limits | `OTP_TTL_SECONDS` (default 300s), `OTP_MAX_ATTEMPTS` (default 5), `OTP_RESEND_COOLDOWN_SECONDS` (default 30s) — all env-configurable. |
| PIN hashing and rate limiting | bcrypt, 10 rounds; separate `pinFailedAttempts`/`pinLockedUntil` from login lockout (`PIN_MAX_ATTEMPTS`/`PIN_LOCKOUT_MINUTES`). |
| Account lockout controls | `LOGIN_MAX_ATTEMPTS`/`LOGIN_LOCKOUT_MINUTES`, independent of the PIN lockout above. |
| Device/session revocation | `DELETE /me/devices/:id` revokes the device and every refresh token issued to it; logout/password-reset revoke by family/by user respectively. |
| RBAC | `requireRole(...)` middleware (unchanged from Phase B), applied to every admin/compliance route. |
| Audit logs | `recordAudit()` (`api/src/utils/audit.js`) — one call site, append-only `AuditEvent` collection, failures are caught and logged rather than ever breaking the user-facing request. |
| Sensitive data masking | `maskPhone`/`maskEmail` (`api/src/utils/mask.js`) for any future log/view that needs it. |
| Private document storage | Local disk (`DOCUMENT_STORAGE_ROOT`, mode `0600`), never served statically; access only via an HMAC-SHA256-signed, 5-minute-TTL token (`api/src/services/privateStorage.js`) — the same contract a real S3/GCS presigned URL would need to satisfy, so swapping in real cloud storage later changes no calling code. |
| Secure refresh-token storage | Server stores only a SHA-256 hash of the refresh token, never the token itself; rotation + reuse detection as described above. |
| Rate limiting (additional, beyond the brief's list) | `express-rate-limit` on `/auth/otp/request`, `/auth/login`, `/auth/forgot-password` — supplements, does not replace, the application-level lockout/attempt-limit controls above. Disabled under `NODE_ENV=test` only, to avoid the test suite's shared app instance exhausting its own rate-limit window (see `api/src/middleware/rateLimit.js`). |

---

## 4. Acceptance criteria — verified end to end

> "A customer must be able to register, verify their phone, authenticate,
> create a profile, submit KYC and see the verification status. Test all
> invalid and unauthorized access scenarios."

All of the above is exercised by the automated test suite
(`api/tests/auth.test.js`, `profile.test.js`, `kyc.test.js`), run against
hand-mocked in-memory Mongoose models (see the "known limitation" note in the
root README — this sandbox cannot reach MongoDB's binary CDN, so these are
true unit tests with the real Mongoose call shape, not a live-database
integration test). Specifically:

- **Happy path:** register → verify registration OTP (session issued) →
  update profile → upload ID + selfie → submit KYC → case reaches
  `under_review` → compliance officer approves it.
- **Invalid/unauthorized scenarios covered:**
  - Registration with a malformed payload (Zod validation).
  - Duplicate phone registration.
  - Login before the registration OTP has been verified.
  - Wrong password, account lockout after `LOGIN_MAX_ATTEMPTS`, and access
    while locked.
  - Incorrect OTP, OTP attempt-limit, OTP resend-cooldown.
  - Refresh-token reuse detection (and that the whole family is revoked,
    not just the reused token).
  - `/me` and every other authenticated route without a token, and with a
    garbage token.
  - Password reset invalidating all prior sessions and the old password.
  - PIN: wrong PIN, PIN lockout, verifying a PIN before one is set,
    malformed PIN rejected by validation.
  - Revoking another user's device (404, not 403 — existence is not leaked
    across accounts).
  - Uploading an unsupported file type.
  - Submitting a KYC case missing the selfie (auto-rejected with a reason).
  - Submitting a document id owned by a different user.
  - Requesting a document access-token as a non-owner, non-reviewer (403).
  - Downloading a document with a missing/malformed signed token (400/401).
  - Calling the admin KYC-review/account-status endpoints as a plain
    customer (403) vs. as the correct staff role (200) vs. with no token at
    all (401).
  - An invalid KYC state transition (e.g. approving a case that was never
    submitted) — `409`.

### Test results (reproduce with `npm test --workspace=api`)

```
✓ tests/auth.test.js     (20 tests)
✓ tests/kyc.test.js      (14 tests)
✓ tests/profile.test.js  (6 tests)
✓ tests/health.test.js   (2 tests)

Test Files  4 passed (4)
     Tests  42 passed (42)
```

`npm run lint --workspace=api` → 0 problems.
`npm run lint --workspace=client` → 0 problems.
`npm run test --workspace=client` → 4/4 passed (pre-existing component tests, unaffected).
`npm run build --workspace=client` → production build succeeds.
The app boots (`createApp()`) with the full route set mounted and the
updated OpenAPI spec (25 documented paths) loads without error.

---

## 5. Client coverage

- **Web** (`client/src/features/{auth,profile,kyc}`): two-step
  registration (form → OTP), login, forgot/reset password, profile editing,
  consent toggles, device list with per-device revoke, transaction-PIN
  creation, and the full KYC upload → select documents → submit → status
  timeline flow.
- **Mobile** (`../mobile/lib/features/{auth,profile,kyc}`): the same flows,
  built against the same endpoints and the same Dio-based `ApiClient`
  (correlation id, token refresh-on-401). Consent management was not ported
  to a mobile screen in this phase (web-only) — see
  `../mobile/README.md`. As with every prior mobile deliverable in this
  repository, this code has **not** been run through `flutter pub get` /
  `flutter analyze` / `flutter test` (no Flutter SDK in this sandbox) and
  must be verified on a machine with Flutter installed before being treated
  as working.

---

## 6. Explicitly out of scope / deferred (consistent with the brief)

- No real KYC/identity-verification vendor is integrated or named — sandbox
  only, by instruction.
- No real cloud object storage (S3/GCS) — local private disk storage with a
  signed-URL-shaped contract, by instruction (no cloud credentials invented).
- No real SMS/email provider — OTPs are logged server-side and, only in
  `development`/`test`, echoed in the API response for testing.
- Wallet, ledger-facing, merchant, USSD and reconciliation modules are
  unchanged from Phase B (still foundations/placeholders) — this module
  does not touch them, per "do not proceed with the next module."
