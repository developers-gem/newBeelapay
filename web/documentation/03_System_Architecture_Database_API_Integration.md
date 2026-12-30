# System Architecture, Database Design, API Architecture & Integration Architecture
## Beelapay South Sudan MVP — Phase 1

This document combines four of the brief's requested deliverables (System Architecture; Database Architecture and ERD; API Architecture and Endpoint Catalogue; Integration Architecture) because they describe one coherent system boundary and are easier to keep consistent as a single artifact.

---

# Part A — System Architecture

## A.1 Technology stack (as specified in the brief)

| Layer | Technology |
|---|---|
| Web | React.js, JavaScript ES6+, React Router, Tailwind CSS, responsive PWA |
| Backend | Node.js, Express.js, REST APIs, JWT auth with refresh-token rotation, RBAC, Zod validation, centralized error handling |
| Database (operational) | MongoDB + Mongoose, indexed, schema-validated |
| Database (ledger) | PostgreSQL — per TDR-001 (`00_Technical_Decision_Record_Ledger_Database.md`) |
| Mobile | Flutter/Dart, Android + iOS, JWT session management, push notifications, camera/document upload, deep linking |
| Storage | Secure cloud object storage abstraction, private access, signed URLs, no publicly accessible KYC documents |

## A.2 Logical architecture (P0 for MVP)

```
┌─────────────────────────────────────────────────────────────────┐
│  Channels: React PWA | Flutter mobile | Merchant portal | USSD   │
└───────────────────────────────┬───────────────────────────────────┘
                                │ HTTPS / USSD gateway
┌───────────────────────────────▼───────────────────────────────────┐
│  API Gateway: auth, rate limiting, request validation (Zod),      │
│  idempotency-key enforcement, request logging                     │
└───────────────────────────────┬───────────────────────────────────┘
        ┌───────────────────────┼───────────────────────┐
┌───────▼────────┐    ┌─────────▼─────────┐   ┌──────────▼─────────┐
│ Identity /      │    │ Account / Wallet /│   │ Payment             │
│ KYC / Family    │    │ FX Service        │   │ Orchestration /     │
│ Service         │    │                   │   │ Merchant / Bills    │
│ (MongoDB)       │    │ (MongoDB +        │   │ (MongoDB + calls    │
│                 │    │  calls Ledger)    │   │  Ledger)            │
└────────┬────────┘    └─────────┬─────────┘   └──────────┬─────────┘
         │                       │                          │
         │              ┌────────▼──────────────────────────▼───┐
         │              │   Ledger Posting Service (PostgreSQL)  │
         │              │   — sole writer of journal/balance     │
         │              │     tables (TDR-001)                   │
         │              └────────┬────────────────────────────────┘
         │                       │ outbox events (ledger.posted, etc.)
┌────────▼───────────────────────▼─────────────────────────────────┐
│  Event Bus (P0 MVP: in-process/async queue; P1: Kafka as scale    │
│  requires — Technical Scope's target architecture names Kafka     │
│  as the long-term choice; MVP may start with a managed queue      │
│  (e.g. SQS-class) and migrate without changing service contracts) │
└───────────────────────────────┬───────────────────────────────────┘
        ┌───────────────────────┼───────────────────────┐
┌───────▼────────┐    ┌─────────▼─────────┐   ┌──────────▼─────────┐
│ Notification    │    │ Reconciliation /  │   │ Admin / Ops Portal  │
│ Service         │    │ Fraud/Risk Service │   │ + Country Config    │
│ (MongoDB)       │    │ (MongoDB)          │   │ (MongoDB)           │
└─────────────────┘    └────────────────────┘   └─────────────────────┘

Integration layer (all sandbox/mock adapters at MVP):
  BankRailAdapter (SSIPSS) · USSD/SMS Gateway Adapter · KYC Provider Adapter
  · FX Rate Provider Adapter · Biller Adapter
```

## A.3 Architecture principles applied (traced to the Technical Scope + brief)

1. **Modular, domain-driven backend** — each box above is an independently deployable Node/Express service (or module within a modular monolith at MVP scale — see A.5) with its own MongoDB collections; only the Ledger Posting Service owns PostgreSQL.
2. **Ledger as sole source of financial truth** — enforced structurally: no service other than the Ledger Posting Service has a PostgreSQL credential.
3. **Country configuration over forks** — every country-varying value (currencies, limits, KYC tiers, USSD code, fee keys) is read from the Country Configuration Engine's config store, never hardcoded.
4. **Idempotency everywhere money moves** — API Gateway enforces an `Idempotency-Key` header on all POST endpoints under `/payments`, `/transfers`, `/ledger` and provider-callback routes; the key is checked against a dedicated idempotency store before the request reaches domain logic.
5. **Event-driven for everything non-transactional** — notifications, reconciliation triggers, analytics are all consumers of the outbox event stream, never synchronous calls from the money-moving path.
6. **Auditability** — every service writes structured audit events (actor, action, entity, before/after where relevant, correlation ID) to a shared audit collection; financial actions additionally inherit PostgreSQL's own transaction log.

## A.4 Correlation and tracing

Every inbound request is assigned (or propagates, if provided by an upstream channel) a `correlationId`, carried through: API Gateway → service → Ledger Posting Service → outbox event → downstream consumers. This satisfies the Milestone Plan's non-negotiable gate: "every financial transaction must have a traceable correlation ID and audit history."

## A.5 Deployment shape for MVP (P0) vs. target (P1/P2)

- **P0 (MVP):** a small number of Node/Express deployables grouped by bounded context (Identity+KYC+Family; Account/Wallet+FX; Payments+Merchant+Bills; Ledger Posting Service; Notifications+Reconciliation+Fraud baseline; Admin/Country-Config) — a "modular monolith of services" rather than 18 separate microservices, to keep operational overhead proportional to a Phase-1 team. Each module still owns its own MongoDB collections and communicates only through defined APIs/events, so later extraction into fully separate services (per the Technical Scope's eventual microservices target) is a deployment change, not a rewrite.
- **P1/P2 (post-MVP):** full microservice decomposition, Kafka as the event backbone, multi-region DR, analytical warehouse — as the Technical Scope's target architecture describes for later phases.

---

# Part B — Database Architecture and Entity Relationship Design

## B.1 PostgreSQL — Ledger database (authoritative)

```
ledger_accounts
  id (pk) | code | type (asset|liability|revenue|expense|equity)
  | currency | owner_type (customer|merchant|internal) | owner_id | status

journal_entries
  id (pk) | transaction_id (fk -> transactions.id) | ledger_account_id (fk)
  | direction (debit|credit) | amount_minor_units | currency
  | created_at (immutable, no updated_at — corrections are new rows)

transactions
  id (pk) | type (transfer|payment|payout|fx|fee|reversal)
  | state (initiated|authorized|posted|settled|failed|reversed|refunded|disputed)
  | idempotency_key (unique) | correlation_id | external_reference
  | created_at | posted_at

idempotency_keys
  key (pk) | transaction_id (fk) | request_hash | response_snapshot | created_at

wallet_balances  (derived/cached projection, rebuildable from journal_entries)
  wallet_id (pk) | available_minor_units | pending_minor_units
  | held_minor_units | ledger_minor_units | currency | updated_at

DB-level constraints (illustrative, not exhaustive):
  - CHECK: sum(journal_entries.amount where direction='debit')
           = sum(journal_entries.amount where direction='credit')
           grouped by transaction_id  (enforced via a trigger, since
           Postgres CHECK constraints cannot aggregate across rows)
  - UNIQUE (idempotency_key) on transactions
  - FK constraints: journal_entries.ledger_account_id -> ledger_accounts.id
                    journal_entries.transaction_id -> transactions.id
```

## B.2 MongoDB — Operational database (per brief: Mongoose, indexed, schema-validated)

```
customers
  _id | phone (unique, indexed) | email | legalName | residenceCountry
  | kycTier | status | riskFlags[] | createdAt

identityDocuments
  _id | customerId (ref) | docType | verificationProviderRef (mock)
  | verificationResult | expiresAt

devices
  _id | customerId (ref) | fingerprint (indexed) | boundAt | riskScore

relationships
  _id | masterCustomerId (ref) | attachedCustomerId (ref)
  | permissions{ view, spend, transfer, receive, manageBeneficiaries }
  | limits{ daily, monthly, category[] }

accounts
  _id | customerId (ref) | currency | product | status

wallets
  _id | accountId (ref) | type | status | limits{...}
  (note: balances themselves are NOT stored authoritatively here —
   this collection mirrors wallet_balances from PostgreSQL via the
   outbox event stream, refreshed on every ledger.posted event)

beneficiaries
  _id | customerId (ref) | destinationType | destinationRef
  | verificationState

merchants
  _id | businessName | kybStatus | settlementAccountId (ref accounts)
  | qrCode (indexed)

billers
  _id | name | category | mockInquiryEndpoint

countryConfigs
  _id | countryCode (unique, indexed) | currencies[] | kycTiers[]
  | feeScheduleKeys[] | rails[] | language | ussdShortCode | version

auditEvents
  _id | actorId | action | entityType | entityId | correlationId
  | before | after | createdAt (indexed on correlationId, createdAt)

complianceCases
  _id | subjectType | subjectId | alertType | status | assignedTo
  | evidence[] | decision | decidedAt

notifications
  _id | customerId (ref) | channel | templateKey | status | sentAt
```

**Indexing notes (P0):** unique index on `customers.phone`, `merchants.qrCode`, `countryConfigs.countryCode`; compound index on `auditEvents (correlationId, createdAt)`; index on `complianceCases.status` for the ops queue.

## B.3 Data isolation model (per brief: "tenant/school-style isolation is NOT required; implement strict customer, family, merchant and administrative data access isolation")

- Every collection that holds customer-identifiable data carries an owning `customerId`/`merchantId`; all queries are scoped by the authenticated principal's own id(s) plus, for a master account, the explicit set of linked `attachedCustomerId`s from `relationships` — never a broad "same org" filter, since there is no tenant concept.
- Admin/operations principals access customer data only through audited, role-gated admin endpoints (see Part D and the Roles document), never through the same endpoints customers use.
- Merchant principals see only their own `merchants`/settlement data, never another merchant's.

---

# Part C — API Architecture and Endpoint Catalogue (P0 unless marked)

All endpoints are versioned under `/api/v1/`, documented via OpenAPI, and validated with Zod schemas at the gateway before reaching domain logic. Money-moving POST endpoints require an `Idempotency-Key` header.

| Domain | Representative endpoints |
|---|---|
| Identity | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/otp/verify`, `GET /me`, `POST /devices/register` |
| KYC | `POST /kyc/submit`, `GET /kyc/status`, `POST /kyc/cases/:id/decision` (admin) |
| Family | `POST /relationships`, `GET /relationships`, `PATCH /relationships/:id/permissions`, `PATCH /relationships/:id/limits` |
| Wallet | `POST /wallets`, `GET /wallets/:id/balance`, `POST /wallets/:id/freeze` (admin), `GET /wallets/:id/transactions` |
| Ledger (internal only — not exposed to clients) | `POST /internal/ledger/post`, `GET /internal/ledger/journal/:transactionId` |
| FX | `POST /fx/quote`, `POST /fx/lock` |
| Payments | `POST /payments/intents`, `POST /payments/:id/authorize`, `POST /payments/:id/execute`, `GET /payments/:id`, `POST /payments/:id/refund` |
| Transfers | `POST /transfers/internal`, `POST /transfers/payout` |
| Merchant | `POST /merchants/onboard`, `POST /merchants/:id/qr`, `GET /merchants/:id/settlements` |
| Bills | `GET /billers`, `POST /bills/inquiry`, `POST /bills/pay` |
| Beneficiaries | `POST /beneficiaries`, `GET /beneficiaries` |
| Reconciliation | `POST /recon/run` (admin/scheduled), `GET /recon/breaks` (admin) |
| Compliance | `GET /compliance/cases` (admin), `POST /compliance/cases/:id/decision` (admin) |
| Admin | `GET /admin/accounts/:id`, `POST /admin/accounts/:id/limit-override` (maker-checker) |
| Country Config | `GET /config/:countryCode` (internal/service use) |
| Provider callbacks (inbound, signed + replay-protected) | `POST /callbacks/bank`, `POST /callbacks/ussd`, `POST /callbacks/kyc`, `POST /callbacks/fx` |
| **P1** Partner/API | `POST /partner/oauth/token`, `GET /partner/webhooks` — deferred to M8, not built at MVP |

## C.1 Callback security (applies to every `/callbacks/*` route)

1. Verify provider signature (HMAC or provider-specific scheme — mocked at MVP with a shared-secret HMAC the sandbox adapter also implements).
2. Check `providerEventId` against the replay-protection store; reject if already processed.
3. Only after both checks pass does the callback invoke domain logic (which itself goes through the same idempotency path as any other money-moving command).

---

# Part D — Integration Architecture (all P0 integrations are sandbox/mock adapters at MVP)

| Integration point | Adapter interface | MVP implementation | Real integration (post-MVP, outside this package's authority) |
|---|---|---|---|
| Bank / SSIPSS | `BankRailAdapter` | Mock: simulates funding/payout with configurable latency and failure injection | Real SSIPSS/bank credentials and certification — explicitly not fabricated here |
| MNO / USSD gateway | `UssdGatewayAdapter` | Mock: local USSD session simulator for test harness | Real MNO short-code and SMPP connection |
| SMS | `SmsGatewayAdapter` | Mock: logs message, returns success | Real SMS provider contract |
| KYC provider | `KycProviderAdapter` | Mock: deterministic approve/reject/review based on test input | Real KYC vendor (e.g. a Smile Identity/Onfido-class provider — vendor not committed here) |
| FX rate provider | `FxRateProviderAdapter` | Mock: static/randomized test rates, clearly labeled non-production | Real FX data provider and spread/fee commercial terms |
| Biller | `BillerAdapter` | Mock: 2–3 sample billers with fixed test amounts | Real biller aggregator integration |

**Adapter contract discipline:** every adapter interface is defined once in the domain layer; swapping mock for real is a configuration/DI change, never a change to calling code. This directly satisfies the brief's instruction to "use sandbox/mock adapters wherever real provider access is unavailable" without weakening the architecture meant to carry real integrations later.
