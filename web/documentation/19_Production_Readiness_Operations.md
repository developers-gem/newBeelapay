# 19. Production Readiness & Operations

Status: written as part of an independent QA/Security/Production-Readiness
audit (2026-12-29). Where a claim below could be executed in this sandbox,
it was executed and the result is stated; where it could not (no Docker
daemon, no MongoDB binary — the same two sandbox limitations documented
throughout this repo since Phase A), that is stated plainly instead of
being assumed.

## 1. Docker configuration

Three Dockerfiles exist: `api/Dockerfile`, `client/Dockerfile`, and
the migration path reuses `api/Dockerfile`'s base image. All build
from the monorepo root as context (`docker build -f api/Dockerfile .`).

**Fixed this audit**: `infrastructure/docker/docker-compose.yml`'s `api`
service was missing `DOCUMENT_SIGNING_SECRET` and
`PAYMENT_PROVIDER_WEBHOOK_SECRET` — both are required (`z.string().min(16)`,
no default) in `api/src/config/env.js`, which validates eagerly at
boot and calls `process.exit(1)` if either is absent. Without this fix, the
`api` container would not start at all under `docker compose up`. Fixed
with the same kind of local-dev-only placeholder value already used for
the two JWT secrets in that file.

**Verified in this sandbox** (no Docker daemon is reachable here —
`docker info` returns "failed to connect to the docker API ... dial unix
/var/run/docker.sock: connect: no such file or directory" — so an actual
`docker compose up` / image build could not be executed):
- `docker compose -f infrastructure/docker/docker-compose.yml config` —
  **parses and resolves successfully** after the fix above (confirmed by
  running it; full resolved config inspected).
- Both Dockerfiles were read in full and reviewed line by line: multi-stage
  builds, `npm install --omit=dev`, non-root `node:20-alpine`/nginx base
  images, container healthchecks defined for both services.

**Since verified**: all images build, and the server setup in `infrastructure/deploy` was run with real
MongoDB, PostgreSQL and HTTPS, including backup and restore. That run found and fixed payments that did not
lower the visible wallet balance on a real MongoDB (ledger migration 005).

## 2. Deployment instructions

For a server, follow `DEPLOY.md` in the repository root. The steps here are for development.

```bash
# 1. Clone the repo, from the repo root:
./scripts/bootstrap-dev.sh        # copies .env.example files, npm install

# 2. Bring up MongoDB + PostgreSQL:
docker compose -f infrastructure/docker/docker-compose.yml up -d mongodb postgres-ledger

# 3. Apply ledger migrations (one-shot job):
docker compose -f infrastructure/docker/docker-compose.yml run --rm ledger-migrate
# or, without Docker: npm run migrate:ledger

# 4. Build and start the API + web containers:
docker compose -f infrastructure/docker/docker-compose.yml up -d api web

# 5. Confirm health:
curl http://localhost:4000/api/v1/health
```

For a staging/production target (no specific platform has been chosen yet
— see Outstanding Decisions, root README item 5), the same three images
(mongodb/postgres are managed services in most platforms, not
self-hosted containers) deploy to any container platform (ECS, Fly.io,
Render, a Kubernetes cluster) that can:
- inject the environment variables in §3 as secrets, not image-baked values;
- run the `ledger-migrate` one-shot job (or `npm run migrate:ledger`)
  before the first `api` deployment, and before every deployment that adds
  a new migration file;
- route `/api/v1/*` to the `api` service and everything else to the `web`
  service (or serve `web`'s static build from a CDN and point
  `VITE_API_BASE_URL` at the `api` service's public URL, rather than
  bundling both behind one container).

## 3. Environment configuration

Fully documented in the root `README.md`'s "Environment variables" section
and in each app's `.env.example`. Summary of what changes between
environments:

| Variable class | Development | Staging/Production |
|---|---|---|
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DOCUMENT_SIGNING_SECRET`, `PAYMENT_PROVIDER_WEBHOOK_SECRET` | Placeholder values in `docker-compose.yml` | Real, random (32+ bytes), unique per environment, injected from the platform's secrets manager — never committed, never reused between environments |
| `MONGODB_URI`, `LEDGER_DATABASE_URL` | Local containers | Managed MongoDB Atlas / managed Postgres connection strings, with TLS and least-privilege DB credentials |
| `WEB_APP_ORIGIN` | `http://localhost:5173` | The real deployed web origin — CORS is origin-restricted to exactly this value (`src/app.js`'s `cors({ origin: env.WEB_APP_ORIGIN })`), so this must be correct or the web app's own API calls will be rejected |
| `VITE_API_BASE_URL` (web) | `http://localhost:4000/api/v1` | The real deployed API origin |
| `RATE_LIMIT_*`, `OTP_*`, `LOGIN_*`, `PIN_*` | Defaults in `env.js` | Review defaults against the final regulatory/UX requirements before go-live; not currently overridden anywhere |

No real `.env` file is committed anywhere in the repo (confirmed this audit
— `find . -name ".env"` returns nothing tracked); `.gitignore` excludes
them.

## 4. CI/CD pipeline

`.github/workflows/ci.yml`, reviewed and fixed this audit:

**Fixed**: the real `packages/financial-core` unit suite (balanced-posting
invariants, insufficient funds, concurrent-debit and concurrent-same-
idempotency-key races, reversals, refunds, holds, exact-money arithmetic —
14 tests) was **never actually run in CI** — only a migration dry run was
(now renamed `ledger-schema-check` is gone; a proper `financial-core` job
runs lint + the real test suite against a real ephemeral Postgres service
container). `packages/shared` (the formatting module every financial
figure on the web app passes through) had no CI job at all either — added
one. This was a real gap: the single most correctness-critical package in
the repo had no automated CI gate on its own tests passing before this fix.

**Added**: a `dependency-audit` job running `npm audit` across
`api`, `client`, `packages/api-contracts` on every push/PR,
deliberately non-blocking (`continue-on-error: true`) so a new upstream
CVE doesn't silently block unrelated work — a human triages the report,
same as this audit did. The job list is now: `api`, `web`, `shared`,
`financial-core`, `dependency-audit`, `docker-build`.

**Verified**: `.github/workflows/ci.yml` parses as valid YAML (checked with
a YAML parser) and `docker-build`'s `needs:` list was updated to wait on
all four test jobs, not just the original two.

**Not yet added**: an actual deploy job (deliberately — no hosting platform
has been chosen; see root README Outstanding Decisions item 5). Add a
`deploy` job, gated on all of the above passing plus a manual approval
environment, once that choice is made.

## 5. Database backup strategy

No backup automation exists yet in this repo (this document is the first
place it is written down) — this is the concrete plan to implement before
production launch:

- **PostgreSQL (the ledger — `packages/financial-core`'s database)**: this
  is the system of record for money. Use the managed provider's
  point-in-time-recovery (PITR) feature if on a managed Postgres (RDS,
  Cloud SQL, etc.) with PITR enabled and a retention window of at least 35
  days; if self-hosted, `pg_basebackup` + continuous WAL archiving to
  object storage, with a nightly `pg_dump` as a secondary, human-restorable
  backup. Backups must be tested by an actual restore drill (§6) — an
  untested backup is not a backup.
- **MongoDB (operational data — users, wallets metadata, payments,
  merchants, KYC cases, etc.)**: managed MongoDB Atlas continuous backups
  (or `mongodump` on a schedule if self-hosted) with the same ≥35-day
  retention.
- **Document storage** (`DOCUMENT_STORAGE_ROOT` — KYC/KYB documents):
  whatever object storage backs this in production needs versioning and
  cross-region replication enabled; these are regulated-identity documents,
  not just convenience files.
- **Retention vs. deletion requests**: South Sudan-specific and general
  data-protection retention/erasure requirements were not specified in any
  brief seen in this engagement — flag this as a compliance/legal
  dependency, not an engineering one, before finalizing retention windows.

## 6. Disaster recovery

| Scenario | Recovery approach |
|---|---|
| Ledger Postgres instance lost/corrupted | Restore from PITR/WAL to the last consistent point; **the ledger's own internal reconciliation** (M11 — `reconcileAccount`, already implemented and tested) is the mechanism to verify the restored ledger's cached wallet balances match the recomputed balances before resuming traffic. Never resume payment processing against a ledger restore that hasn't passed this check. |
| MongoDB instance lost/corrupted | Restore from the managed backup; Mongo holds no money state (the ledger does), so the worst case is losing recent non-financial writes (notifications, audit metadata not yet in the append-only `AuditEvent` collection's own backup) — still restore from the most recent snapshot and replay any available application logs for anything time-sensitive (pending OTPs, in-flight KYC submissions). |
| A bad deploy / regression reaches production | Roll back to the previous container image tag (both `api` and `web` are independently versioned images); the ledger's append-only, idempotency-keyed design (never overwritten, only reversed/refunded with compensating entries) means a rollback never has to "undo" a financial write at the database level the way a naive UPDATE-based schema would. |
| A payment provider is down/misbehaving | Already handled in the running system, not just DR: the dead-letter queue (`DeadLetter` model + admin manual-resolve endpoints) and the configurable per-provider simulation modes (success/failure/delayed/outage) exist precisely so a provider outage degrades to "payments queue for manual review," not silent data loss or silent double-processing. |
| Suspected unauthorized access / breach | Rotate `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` immediately (invalidates every outstanding session — refresh-token rotation-with-reuse-detection is already implemented and tested, so this is a supported, tested code path, not a novel one); rotate `DOCUMENT_SIGNING_SECRET` and `PAYMENT_PROVIDER_WEBHOOK_SECRET`; review `AuditEvent` (append-only, confirmed this audit to have no update/delete code path anywhere in the codebase) for the actual blast radius before deciding further action. |

A full disaster-recovery drill (actually restoring a backup and running
the M11 reconciliation check against it) has not been performed — it
cannot be, in this sandbox, without a real deployed Postgres/Mongo
instance. This is the single most important pre-launch operational item
in this whole document: **schedule and run a real restore drill before
go-live**, not just read this plan.

## 7. Logging & monitoring

**Already implemented and verified in this audit**:
- Structured JSON logging via `pino`/`pino-http`, with a correlation ID
  (`requestContext` middleware) attached to every request and echoed in
  the `x-correlation-id` response header (confirmed in `tests/health.test.js`
  and reused by every other test file's assertions).
- `LOG_LEVEL` is environment-controlled; secrets are never logged (no
  request body logging of password/PIN fields — `pino-http`'s default
  config here logs method/path/status/duration, not full bodies).
- A single centralized `errorHandler` (reviewed in full this audit) means
  every unhandled error is logged server-side at `error` level with full
  detail, while the client only ever receives `{ code, message,
  correlationId }` — no stack traces or internals leak to callers.
- `GET /api/v1/health` reports structured per-dependency status (mongodb,
  and implicitly the ledger Postgres via its own connection) — suitable
  for both human checks and container/platform health probes (already
  wired into both Dockerfiles' `HEALTHCHECK` directives).

**Not yet wired up** (genuinely open, not assumed): no external
log-aggregation (e.g. a hosted log sink) or metrics/alerting stack (e.g.
Prometheus/Grafana, or a hosted APM) is configured — `pino` writes
structured JSON to stdout, which any container platform can ship
elsewhere, but nothing currently ships it. Before production: wire stdout
to the platform's log aggregator, and add alerting on at minimum: `/health`
dependency failures, 5xx rate, the dead-letter queue's size (a growing DLQ
means a payment provider integration is actively failing), and the
reconciliation module's unmatched-exception queue size.

## 8. Incident response runbook

A first runbook, to be refined with real on-call practice:

1. **Detect** — alert fires (once §7's alerting exists) or a report comes
   in. Check `GET /api/v1/health` first; check recent `AuditEvent` entries
   and the admin dashboard's risk alerts (`riskAlerts` — already
   implemented: stale KYB, stale frozen wallets, payments stuck
   under_review) for context.
2. **Classify severity**:
   - **SEV1 (financial integrity at risk)** — any sign of a double posting,
     an unbalanced ledger entry, or a ledger/wallet-balance mismatch
     (`reconcileAccount` disagreement). Stop new payment processing
     (feature-flag or scale the `api` service to zero) before investigating
     further — see the non-negotiable release condition this mirrors.
   - **SEV2 (security)** — suspected unauthorized access, a leaked secret,
     an exploited vulnerability. Follow the "suspected breach" row in §6
     immediately (secret rotation), then investigate.
   - **SEV3 (degraded service)** — a payment provider outage, elevated
     error rates, DLQ growth. The system already degrades gracefully here
     (dead-letter + manual resolve) — monitor and resolve via the existing
     admin tools rather than an emergency code change.
3. **Communicate** — who gets notified and how is an organizational
   decision not yet made for this engagement (no on-call tool/escalation
   policy has been specified) — flag this as an open item for the client,
   not something to guess at.
4. **Contain** — rotate the relevant secret(s) (§6); for a SEV1, use the
   existing maker-checker admin reversal/refund/freeze tooling (already
   built, tested, and — as of this audit — authorization-hardened) rather
   than a direct database edit, which would bypass the ledger's own
   invariants and audit trail.
5. **Resolve** — fix forward (roll back the deploy, or patch and redeploy)
   and verify via the M11 reconciliation check and the specific automated
   test(s) that should have caught the issue, adding one if none did
   (exactly the pattern this audit itself followed for the wallet
   freeze/unfreeze IDOR finding — see the audit report).
6. **Post-incident** — write up what happened, why, and what test/control
   now exists to prevent recurrence, in `documentation/`, following this
   repo's existing practice of a dated, evidence-backed written record.

## 9. Security checklist (pre-production)

Status column reflects this audit's actual findings — "Done" means
verified in this audit, not assumed from an earlier phase.

| Item | Status |
|---|---|
| JWT access-token TTL short-lived (15m), refresh TTL bounded (30d), rotation + reuse detection | ✅ Done — verified via `auth.test.js` |
| RBAC enforced on every admin/finance/compliance route | ✅ Done — extensive existing coverage + this audit's new IDOR regression test |
| IDOR / broken object-level authorization audited on every wallet/payment/document endpoint | ✅ Done — **one critical finding (wallet freeze/unfreeze), fixed and regression-tested this audit** (see audit report) |
| Maker-checker (four-eyes) on sensitive financial admin operations | ✅ Done — pre-existing, re-verified passing |
| Rate limiting on brute-force-attractive endpoints (OTP, login, password reset) | ✅ Done — pre-existing |
| Rate limiting on the general API surface | ✅ **Added this audit** — previously only the three endpoints above were throttled |
| NoSQL/injection protection (Zod strict typing before any Mongo query construction) | ✅ Verified this audit — spot-checked schema types and query-construction call sites |
| File upload validation (MIME allowlist + size cap) | ✅ Verified this audit |
| Webhook signature verification + replay protection | ✅ Verified this audit (`ingestProviderCallback`'s `ProviderCallback.findOne({provider, eventId})` dedup) |
| Audit log append-only (no update/delete code path) | ✅ Verified this audit (grepped the whole codebase for any `AuditEvent` mutation call — none exist) |
| Sensitive data masking for non-privileged roles | ✅ Done — pre-existing (`utils/mask.js`), re-verified in passing tests |
| No committed secrets / `.env` files | ✅ Verified this audit |
| Dependency vulnerability scan run and triaged | ⚠️ **Partially remediated this audit** — see the audit report's dependency section: `zod` high-severity resource-exhaustion advisory mitigated via explicit array-length bounds on every affected request schema (verified, tests pass) rather than a blind major-version bump; `mongoose`/`mongodb` critical advisory and the `zod` package's own major-version fix are both **open, tracked, not silently fixed** — a major-version bump of either needs dedicated regression testing against a real MongoDB instance this sandbox does not have; `react-router-dom` was upgraded to the patched 7.18.8 and verified (build+lint+tests pass) |
| TLS termination | ⚠️ Not configured in this repo — assumed to be the hosting platform's/load balancer's responsibility; confirm before go-live |
| Secrets never logged | ✅ Verified this audit (reviewed `errorHandler.js` and the `pino-http` config) |
| CORS restricted to the real web origin | ✅ Verified (`cors({ origin: env.WEB_APP_ORIGIN })`) |
| Security headers (helmet) | ✅ Verified (`app.use(helmet())`) |
| Dependency audit wired into CI | ✅ **Added this audit** |

## 10. API documentation

Already implemented and unaffected by this audit: the OpenAPI spec lives
in `packages/api-contracts/openapi/openapi.yaml` and is served at
`/api/docs` by the running API (`swagger-ui-express`) — confirmed loading
without error as part of `createApp()`'s boot sequence (exercised by every
test file that imports `app.js`). It is the single source of truth for the
contract and is generated from/kept beside the same Zod schemas the API
actually validates against, so it cannot silently drift from the real
validation behavior the way a hand-maintained spec could.
