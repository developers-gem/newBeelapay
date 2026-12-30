# Security & Compliance Architecture + User Roles and Permission Matrix
## Beelapay South Sudan MVP — Phase 1

---

# Part A — Security and Compliance Architecture

Directly traced to the Technical Scope's Security table (Section 5 reference) and the brief's architecture requirements.

## A.1 Encryption and key management (P0)

- TLS 1.3 in transit for all client-to-gateway and service-to-service traffic.
- AES-256 (or cloud-platform equivalent) encryption at rest for MongoDB and PostgreSQL.
- Secrets (DB credentials, JWT signing keys, mock-adapter shared secrets) held in a centralized secrets manager (e.g. AWS Secrets Manager/KMS-class service) — never committed to source control or baked into images.
- Key rotation policy defined (e.g. JWT signing key rotated on a schedule with overlap period for in-flight tokens); separation of duties for who can trigger a rotation vs. who can read decrypted secrets.

## A.2 Authentication and authorization (P0)

- JWT access tokens (short-lived) + refresh-token rotation (a used refresh token is invalidated and reissuing a new one; reuse of an already-rotated refresh token revokes the whole session family — standard rotation-detection pattern).
- MFA required for: master-level sensitive actions (Section B below), any admin-console login, any limit-override action.
- USSD: PIN-only (no password), short-lived session, PIN attempts rate-limited with lockout.
- RBAC enforced at the API Gateway (coarse: which role may call which route) **and** at the service layer (fine: which records a given principal may act on — see Part B's data-isolation notes).
- Maker-checker (two-person authorization) required for: admin limit overrides, manual ledger-adjacent compensating-entry triggers, KYC tier changes at scale, and compliance case closures above a configurable risk threshold.

## A.3 Fraud and transaction monitoring (P0 baseline; P1 advanced)

- Pre-transaction: velocity rules, new-device step-up, basic geography/behavior flags (per Functional Spec Section 15).
- Post-transaction: monitoring job scans completed transactions against the same rule set for patterns not caught in real time, raising compliance cases.
- **P1:** machine-learning risk scoring (ties to the Credit/ML Engineer role in the approved effort estimate, scheduled for post-MVP milestones).

## A.4 Audit logging (P0)

- Every financial and administrative action writes to `auditEvents` (MongoDB) with actor, action, entity, before/after snapshot where applicable, and correlation ID; financial postings are additionally immutable at the PostgreSQL layer itself (Section 4/9 of the Ledger Design).
- Audit logs are append-only from the application's perspective (no update/delete API exposed); retention and export policy configurable per country.

## A.5 Privacy (P0)

- PII minimization: only fields required for KYC/AML/operational need are collected.
- Masking: full document numbers, full card/account numbers (where applicable) are masked in all non-privileged views and logs.
- Purpose limitation: customer data is not used outside the module that collected it without a defined internal data-sharing contract (e.g. KYC → Compliance only, never KYC → Marketing).
- No public, unauthenticated access to KYC documents at any time — private object storage with signed, short-lived URLs only (per brief's storage requirement).

## A.6 Application and infrastructure security (P0)

- Secure mobile storage (Flutter: platform keystore/keychain for tokens, never plaintext).
- Network segmentation: database tier not internet-reachable; admin console on a separate, more restricted ingress path than customer-facing APIs.
- WAF/API protection in front of the gateway; private subnets for compute and data tiers; controlled egress (the adapters' mock endpoints and, later, real provider endpoints are the only permitted egress destinations).
- Testing (P0 before launch): SAST and dependency scanning in CI on every build; DAST and a penetration test pass before the M3 production launch gate (non-negotiable per the Milestone Plan).

## A.7 Compliance posture (explicitly bounded)

This package does not assert South Sudan's current e-money licensing status, nor any specific regulator's data-residency rule, because the brief and the Technical Scope both prohibit inventing regulatory approvals. The architecture is built to **support** compliance work that is tracked but not fabricated here:
- Country Configuration Engine carries a `dataResidency` field (not yet populated with a specific binding rule).
- Reporting/export hooks exist (Section 18 of the Functional Spec) for whatever regulator submission format is confirmed later.
- Section 8 of the PRD lists exactly which regulatory/provider facts remain open and must come from the client/legal counsel, not from this planning exercise.

---

# Part B — User Roles and Permission Matrix

## B.1 Roles (P0 unless noted)

| Role | Description |
|---|---|
| Customer (master) | Primary account holder; full control of own wallet and linked attached accounts within configured limits |
| Customer (attached) | Family member with a private wallet, governed by permissions the master has granted |
| Merchant | Business user; manages own settlement account, QR codes, views own transactions |
| Compliance / KYC Analyst | Reviews KYC submissions and compliance-case alerts; cannot move money |
| Finance Operations | Operates reconciliation console; resolves exceptions; cannot change customer permissions |
| Support Agent | Read-mostly customer-service view (masked PII); can trigger limited actions (e.g. PIN reset initiation) but not limit overrides or fund movement |
| Admin / Super-Admin | Full operational control plane access including limit overrides (maker-checker enforced), country configuration changes |
| **P1** Partner/Developer | API-key holder for the future partner platform (M8) — not provisioned at MVP |

## B.2 Permission matrix (P0 scope)

| Action | Master | Attached | Merchant | Compliance | Finance Ops | Support | Admin |
|---|---|---|---|---|---|---|---|
| View own wallet balance/history | ✓ | ✓ | ✓ (settlement) | – | – | masked view | ✓ |
| View linked attached-account activity | ✓ | – | – | – | – | masked view | ✓ |
| Initiate transfer/payment | ✓ | per permission grant | ✓ (accept only) | – | – | – | – |
| Set attached-user limits/permissions | ✓ | – | – | – | – | – | override only |
| Submit KYC | ✓ | ✓ | ✓ (KYB) | – | – | – | – |
| Decide KYC/compliance case | – | – | – | ✓ | – | – | escalation only |
| Run/view reconciliation | – | – | – | – | ✓ | – | ✓ |
| Freeze/unfreeze wallet | – | – | – | flag only | – | – | ✓ (maker-checker) |
| Override transaction limit | – | – | – | – | – | – | ✓ (maker-checker) |
| Change country configuration | – | – | – | – | – | – | ✓ (super-admin only) |
| View raw/unmasked PII | – | – | – | ✓ (case-scoped) | – | – | ✓ (justified, audited) |

## B.3 Enforcement notes

- This matrix is enforced in code as a declarative policy table consumed by a single authorization middleware — not scattered `if (role === 'admin')` checks — so that the matrix above and the implementation cannot silently drift apart.
- Every denied action attempt is itself an audit event (helps detect probing/misconfiguration, not just successful actions).
