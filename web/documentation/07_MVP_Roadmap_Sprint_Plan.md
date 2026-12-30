# MVP Development Roadmap and Detailed Sprint Plan
## Beelapay South Sudan MVP — Phase 1 (Months 1–6)

This roadmap is the Phase-1 subset of the already-approved Master Milestone Plan (M0–M3), not a new timeline — it does not change any date, milestone name or exit gate already agreed with the client. It adds sprint-level granularity underneath those four milestones for Claude Code execution planning.

## 1. Roadmap overview (unchanged from the approved Milestone Plan)

| Milestone | Timing | Focus |
|---|---|---|
| M0 — Mobilize & Architect | Month 1 | Architecture/ledger sign-off (incl. TDR-001), environments, provider onboarding start |
| M1 — Financial Core | Months 2–3 | Identity, KYC, accounts/wallets, ledger, FX foundation |
| M2 — Payments, Channels & Commerce | Months 3–5 | Transfers, payment orchestration, USSD/SMS, merchant, bills |
| M3 — South Sudan MVP Launch | Months 5–6 | Reconciliation, fraud baseline, security/load testing, UAT, controlled launch |

## 2. Sprint plan (2-week sprints, 12 sprints across Months 1–6)

### Sprint 0–1 (Month 1) — M0 territory
- TDR-001 review and sign-off (blocking — no ledger code starts before this).
- Repo scaffolding: Node/Express backend skeleton, React web skeleton, Flutter skeleton, CI/CD pipeline.
- Infra: environments (dev/staging), Terraform baseline, secrets manager, MongoDB + PostgreSQL provisioned.
- Country Configuration Engine skeleton + South Sudan config record.
- Mock adapters scaffolded (interfaces defined, no real integration yet) for Bank, USSD/SMS, KYC, FX, Biller.

### Sprint 2–3 (Month 2) — M1 start
- Identity & Customer (M01): registration, auth, JWT + refresh rotation, device binding.
- KYC submission flow (M02) against the mock KYC adapter; case-management skeleton.
- Ledger Posting Service (M05) core: schema, posting API, idempotency protocol, DB constraints/triggers.

### Sprint 4–5 (Month 2–3) — M1 continues
- Family & Relationship Management (M03): master/attached linking, permission matrix, limits.
- Account & Wallet (M04): multi-currency wallet lifecycle, four-balance model, limits.
- FX & Currency Engine (M06) foundation: quote/lock against mock FX adapter.
- Admin/RBAC skeleton (M31 baseline) + security middleware (auth/authz, audit logging wired in from the start, not bolted on later).

**M1 exit gate (unchanged):** registration → KYC → account/wallet → family link → ledger posting → reversal works in sandbox with balanced books and automated financial tests.

### Sprint 6 (Month 3) — M2 start
- Internal transfer flow end-to-end (wallet-to-wallet, ledger-posted, idempotent).
- Payment Orchestration (M07) state machine; provider adapter retry/callback-verification pattern built once, reused by all adapters.

### Sprint 7–8 (Month 3–4) — M2 continues
- Bank/SSIPSS adapter (mock) (M10) + outbound payout flow.
- USSD menu tree (M09) against the mock USSD gateway adapter; SMS OTP/notifications (M13 baseline).
- Merchant onboarding + QR payment flow (M08); merchant settlement posting.

### Sprint 9 (Month 4–5) — M2 continues
- Bill payment flow (M11) against mock biller catalogue.
- Beneficiary management (M12).
- Notification service event-wiring completed across all P0 flows.

**M2 exit gate (unchanged):** all critical South Sudan transaction journeys pass integration, financial, security and end-to-end testing.

### Sprint 10 (Month 5) — M3 start
- Reconciliation engine (M21): daily matching job, exception queue in admin portal.
- Fraud/risk baseline rules (M24 baseline): velocity, new-device step-up, manual-review queue.
- Admin/Operations portal (M31) completed: case management, reconciliation console, account controls with maker-checker.

### Sprint 11 (Month 5–6) — M3 continues
- Security testing pass (SAST/DAST) and remediation.
- Load/resilience/backup-restore/DR testing against the stated NFR targets (p95 latency, availability).
- Full UAT across master, attached, merchant and operations personas.

### Sprint 12 (Month 6) — M3 close
- Production monitoring/alerting/dashboards/runbooks finalized.
- Controlled production launch, stabilization window.

**M3 business gate (unchanged):** 10,000 active-wallet target; 100 merchants; core USSD journeys live; financial reconciliation proven; licensing work submitted as required.

## 3. Dependencies and blocking relationships

- TDR-001 approval blocks all ledger posting code (Sprint 2 onward).
- KYC adapter mock must exist before any registration flow can reach "active" status (affects Sprint 2–3).
- Payment Orchestration's generic retry/callback pattern (Sprint 6) should land before any specific adapter (bank, USSD) is built on top of it, to avoid each adapter inventing its own retry logic.
- Reconciliation (Sprint 10) depends on the outbox event stream (built alongside the Ledger Posting Service in Sprint 2–3) already being populated by real traffic from Sprints 4–9.

## 4. Explicit out-of-sprint-plan items

Everything in the PRD's Section 5 ("Explicit non-goals for Phase 1") — lending, agent network, cross-border, treasury, disputes automation, open API/partner platform, M33 chat room — has no sprint allocation in this plan and must not be pulled forward without an explicit scope change, consistent with the Milestone Plan's own change-control language.
