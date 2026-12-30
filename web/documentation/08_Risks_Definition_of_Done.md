# Technical Risks and Mitigation Plan + Definition of Done and Acceptance Criteria
## Beelapay South Sudan MVP — Phase 1

---

# Part A — Technical Risks and Mitigation Plan

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Ledger database decision (TDR-001) not approved in time, blocking M1 start | Medium | High | TDR-001 delivered now, ahead of Sprint 2; escalate for sign-off in Sprint 0–1 |
| 2 | MongoDB/PostgreSQL dual-database operability underestimated (two backup/restore/runbook processes) | Medium | Medium | DBA/PostgreSQL Specialist role already budgeted in the approved effort estimate; runbook work scheduled in Sprint 0–1, not deferred |
| 3 | Mock adapters diverge from real provider behavior, causing late-discovered integration bugs | High | Medium | Adapter interfaces designed from the real provider's known contract shape where published (e.g. standard webhook/callback patterns); contract tests written against the interface, not the mock, so swapping in a real implementation is validated the same way |
| 4 | USSD/SMS reliability under real poor-connectivity conditions untested until late | Medium | High | USSD built and tested against simulated poor-connectivity conditions from Sprint 7, not only at UAT |
| 5 | Idempotency gaps in a money-moving path discovered post-launch | Low (if disciplined) | Critical | Idempotency is enforced centrally at the gateway/ledger boundary, not re-implemented per feature; contract tests explicitly replay every money-moving endpoint |
| 6 | Reconciliation breaks discovered too late to fix before launch | Medium | High | Reconciliation engine built in Sprint 10, exercised against real Sprint 4–9 traffic for a full sprint before the M3 gate, not built and tested in the same sprint it's needed |
| 7 | Regulatory/licensing dependency (South Sudan e-money approval) outside engineering's control delays go-live | Medium | High | Tracked as a business/legal dependency (PRD Section 8), not engineered around or assumed away; engineering readiness and regulatory readiness tracked on separate, explicit tracks |
| 8 | Scope creep — P1/P2 modules pulled into Phase 1 informally | Medium | Medium | PRD Section 2/5 scope boundary enforced via the Milestone Plan's own change-control clause; any addition goes through a change request, consistent with prior project practice on this engagement |
| 9 | Team ramp-up slower than the approved effort estimate assumes | Medium | Medium | Role-by-role effort already defined in the approved Total Project Effort estimate; staffing plan tracked against it from Sprint 0 |
| 10 | Security testing (pen test) findings land late and block the M3 gate | Medium | High | SAST/dependency scanning in CI from Sprint 0–1 (continuous, not a late gate); DAST and formal pen test scheduled with buffer before the M3 exit gate, per the Milestone Plan's non-negotiable quality gates |

---

# Part B — Definition of Done and Acceptance Criteria

## B.1 Definition of Done (applies to every P0 feature before it is considered complete)

A feature is "done" only when all of the following hold:

1. Implemented against the approved API contract (OpenAPI spec) and Zod validation schemas.
2. Unit tests cover domain rules, including edge cases (e.g. a transfer request that would overdraw an available balance).
3. For anything touching the ledger: a balanced-books test exists and passes (sum of debits = sum of credits for every transaction produced by the feature).
4. For anything money-moving: an idempotency-replay test exists and passes (same request/callback sent twice produces one effect).
5. Integration test exists exercising the feature against its mock adapter (where applicable).
6. Audit events are emitted for the action and verified in a test.
7. RBAC/permission checks verified by a test that asserts both the allowed and a representative denied case.
8. Code reviewed and merged via the standard CI pipeline (lint, SAST, dependency scan all green).
9. API documented (OpenAPI) and, where user-facing, included in the relevant mobile/web feature.

## B.2 Milestone-level acceptance criteria (unchanged from the approved Milestone Plan + Commercial Proposal's Acceptance Triggers)

| Milestone | Acceptance trigger |
|---|---|
| M0 | Architecture, backlog, environments and governance accepted — including TDR-001 sign-off |
| M1 | Financial core and ledger accepted: registration → KYC → account/wallet → family link → ledger posting → reversal demonstrated in sandbox with balanced books and automated financial tests passing |
| M2 | Payments, channels and commerce accepted: all critical South Sudan transaction journeys pass integration, financial, security and end-to-end testing |
| M3 | South Sudan MVP production readiness/launch accepted: business gate of 10,000 active-wallet target and 100 merchants tracked; reconciliation proven; security testing and critical remediation complete; full UAT passed across all personas |

## B.3 Non-negotiable quality gates (carried over verbatim from the approved Milestone Plan — apply throughout, not only at milestone boundaries)

- No production money movement without balanced double-entry ledger validation.
- All payment APIs idempotent and safe against duplicate callbacks/retries.
- Every financial transaction traceable via correlation ID and audit history.
- Reconciliation operational before production launch.
- Security testing and critical remediation are release blockers.
- Backups, restore and disaster-recovery procedures tested before production.
- USSD and SMS journeys tested under poor/unstable connectivity conditions.
- Country-specific rules configurable; no country code forks.
- External provider failures must not corrupt Beelapay's ledger.
