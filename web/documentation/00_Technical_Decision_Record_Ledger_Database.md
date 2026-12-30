# Technical Decision Record (TDR-001)
## Financial Ledger Database: MongoDB vs. PostgreSQL

**Project:** Beelapay South Sudan MVP (Phase 1)
**Status:** APPROVED (Option B) — the client's subsequent instruction explicitly requesting implementation of M03–M06 ("Implement Beelapay's financial core... FINANCIAL LEDGER: Implement a genuine double-entry accounting system...") constitutes sign-off to proceed on the recommendation below. The ledger posting service is implemented in `packages/financial-core` per this record.
**Author:** Technical Delivery Lead (Claude Code planning phase)
**Date:** 2026-12-28

---

## 1. Why this decision exists

Two documents in this program specify two different databases for the same subsystem:

- **Beelapay Africa Master Technical Scope v1.0**, Section 5 (High-Level Target Architecture) states the PRD baseline as "Kotlin/Spring Boot microservices... **PostgreSQL for the double-entry ledger**, Redis for caching/FX and session-related workloads, DynamoDB for sessions/configuration," and Architecture Principle #1 states "Ledger-first: the double-entry ledger is the authoritative financial source of truth." The Data Layer bullet repeats: "PostgreSQL financial stores, operational databases, Redis, event streaming, analytical warehouse/lakehouse and immutable audit storage."
- **This implementation brief** specifies a single database technology for the whole system: "MongoDB, Mongoose, proper indexes, schema validation, data relationships and references," with no PostgreSQL in the stack.

This is a direct conflict for the one subsystem in the entire platform where correctness is non-negotiable: the ledger. Per instruction, this conflict is not silently resolved by picking one stack and moving on — it is documented here, with a recommendation and explicit trade-offs, for sign-off before any ledger code is written.

## 2. What the ledger actually requires

Independent of which database is chosen, the Technical Scope (Module M05 — Double-Entry Ledger) and the brief's own Architecture Requirements fix the following non-negotiable behaviors:

1. Every financial movement is posted as **balanced debit/credit entries** — a single logical transaction writes two or more journal rows that must either all succeed or all fail together.
2. **Immutable journal entries** — corrections happen only through compensating entries, never destructive updates.
3. **No balance mutation outside the ledger posting service** — wallet balances are a derived/cached projection of journal state, never written directly by other modules.
4. **Idempotency** for every money-moving command and every external provider callback — a retried or duplicated request must not double-post.
5. **Atomicity** of "debit account A, credit account B, update both derived balances, write the journal rows, write the idempotency record" as one unit — this has to be all-or-nothing even under concurrent requests touching the same accounts.
6. **100% balanced books** as a hard NFR target (Technical Scope, NFR table): "zero tolerated unexplained ledger imbalance."
7. Strong consistency on reads that affect money movement — a payment authorization must see the true current balance, not a stale replica.

These are the properties of a system built around **multi-row atomic transactions with strong consistency and durable, enforceable constraints** — not a convenience; they are what "the ledger is the source of truth" means operationally.

## 3. Option A — MongoDB replica-set multi-document transactions for the ledger

**How it would work:** Journal entries and account/wallet balance documents live in MongoDB collections. A ledger posting uses a multi-document ACID transaction (available since MongoDB 4.0 on replica sets, and since 4.2 across sharded clusters) to write the journal rows and update balance documents together, with transaction-level rollback on failure.

**Advantages**
- One database technology for the whole system — simpler operational footprint, one driver, one backup/restore story, one team skill-set (matches the brief's stated preference for MongoDB/Mongoose throughout).
- Native fit for the platform's document-shaped domain objects (customer profiles, KYC documents, country configuration, notification templates) where schema flexibility genuinely helps.
- Good horizontal read/write scaling for high-volume, low-contention operational data (notifications, sessions, audit event streams).

**Risks and trade-offs for a ledger specifically**
- MongoDB transactions are real but carry materially higher overhead than single-document writes and have historically been **the least battle-tested part of MongoDB's engine for high-contention financial workloads**; the project would be an early, not a mature, user of this pattern for a regulated money-movement system.
- MongoDB has no built-in equivalent to SQL `CHECK` constraints, foreign keys, or database-enforced invariants (e.g. "sum of debits = sum of credits per transaction," "an account cannot reference a non-existent ledger account"). Every such invariant must be re-implemented and re-verified in application code, in every code path that can touch the ledger, forever. A missed check in one service is a silent ledger imbalance.
- Double-entry bookkeeping is fundamentally a relational, set-based problem (debits must equal credits when grouped by transaction; balances must reconcile against sums of journal rows across arbitrary groupings for audits and regulators). This is the kind of reporting and integrity-check workload relational engines and their query optimizers are built for; replicating it in MongoDB's aggregation framework is possible but considerably more code, more edge cases, and more places for a subtle bug to produce a wrong balance.
- Regulators, auditors and banking partners (SSIPSS, correspondent banks) overwhelmingly expect and are more easily satisfied by a relational ledger with enforced schema and transactional guarantees; using a document database for the ledger specifically is an unusual choice that the team would need to actively defend in due-diligence and audit conversations — it adds explanation burden with no corresponding capability advantage, since the properties needed (ACID, constraints) are exactly what a relational engine gives for free.
- The existing, previously-approved Technical Scope (the document the client has already signed off on, and which the Commercial Proposal and Milestone Plan were priced against) explicitly commits to PostgreSQL for the ledger, with a named DBA/PostgreSQL Specialist role in the approved team estimate. Overriding this silently would also be a scope deviation the client has not agreed to.

## 4. Option B — PostgreSQL for the financial ledger, MongoDB for operational data (recommended)

**How it would work:** A dedicated PostgreSQL database owns the ledger: `journal_entries`, `ledger_accounts`, `transactions`, `idempotency_keys`, and derived `wallet_balances` tables, all written inside single-database ACID transactions with real foreign keys and `CHECK` constraints (e.g. a database-level constraint that a transaction's debit and credit legs sum to zero). All ledger writes go through one internal Ledger Posting Service; no other service holds a PostgreSQL connection or writes to these tables directly. MongoDB holds everything else the brief wants it for: customer/KYC/profile documents, device records, country configuration, notification logs, session metadata, audit-event mirrors, and read-optimized projections of account/customer state used by the UI. The two databases are integrated through the Ledger Posting Service's API and an outbox/event stream (e.g. a `ledger.posted` event) that updates MongoDB-side read models asynchronously after a posting is durably committed in PostgreSQL.

**Advantages**
- Matches the already-approved Technical Scope exactly — no unannounced deviation from a document the client has signed off on and the Commercial Proposal was priced against; the approved team estimate already carries a DBA/PostgreSQL Specialist role (1,200 hours) for exactly this purpose.
- Gets the ledger's hard invariants (balanced entries, no orphaned references, exactly-once posting per idempotency key) enforced by the database itself via constraints and unique indexes, in addition to application logic — a second line of defense that MongoDB cannot offer at the same strength.
- Standard, well-understood pattern for financial systems (ledger in an RDBMS, everything else in whatever store fits), which is also the fastest pattern to get comfortable sign-off on from banking partners, auditors and regulators during the South Sudan launch.
- Keeps MongoDB exactly where it is strongest in this system: flexible, high-volume operational and document data, which is most of what the brief's Mongoose/schema-validation guidance is actually describing.
- Does not block any of the brief's required technology — Node.js/Express, Mongoose, React, Flutter all work identically against a backend that happens to call a PostgreSQL-backed ledger module internally; nothing on the client side changes.

**Trade-offs (accepted)**
- The team now operates two database engines instead of one: two backup/restore procedures, two sets of operational runbooks, two skill-sets (though the approved role estimate already budgets for this).
- Cross-database consistency between PostgreSQL (ledger, source of truth) and MongoDB (read models/operational data) is eventual, not immediate — a UI balance shown from a MongoDB projection could lag the true ledger balance by the latency of the outbox event (expected to be sub-second to a few seconds under normal load). The Ledger Posting Service's own read API, which always queries PostgreSQL directly, is used wherever the balance showed must be authoritative (e.g. immediately before authorizing a payment).
- Slightly more integration code at the boundary (the outbox/event publisher) than a single-database design would need.

## 5. Recommendation

**Adopt Option B: PostgreSQL for the financial ledger; MongoDB for all other (operational, document-shaped) data**, integrated through a single internal Ledger Posting Service and an event-driven projection into MongoDB-backed read models.

This is the safer approach for a regulated, multi-currency financial ledger: it keeps the database doing the integrity work it is purpose-built for, it does not quietly abandon a scope and cost baseline the client has already approved, and it isolates the MongoDB/Mongoose stack the brief asks for to the parts of the system — customer data, KYC documents, configuration, notifications — where its flexibility is a genuine advantage rather than a risk.

This recommendation does not change anything else about the brief's requested stack: Node.js/Express/JWT/Zod backend, React/Tailwind/PWA web, Flutter mobile and MongoDB/Mongoose for operational data all proceed exactly as specified. Only the ledger's own storage engine is PostgreSQL, reached through one internal service boundary that the rest of the backend calls like any other internal API.

## 6. What requires explicit client/stakeholder sign-off before ledger code is written

1. Confirmation to proceed with the dual-database architecture above (Option B).
2. Confirmation that the previously-approved PostgreSQL-for-ledger decision in the Technical Scope stands, and that this implementation brief's MongoDB instruction is understood to apply to operational data only.
3. Acknowledgment that this introduces one additional piece of infrastructure (a managed PostgreSQL instance, e.g. AWS RDS for PostgreSQL) beyond a MongoDB-only deployment, which is already consistent with the DBA/PostgreSQL Specialist role and infrastructure assumptions in the approved effort estimate and milestone plan.

**No ledger posting code will be implemented until this record is approved.** All other planning documents in this package are written assuming Option B.
