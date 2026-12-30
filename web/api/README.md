# Beelapay API

Node.js/Express backend for the Beelapay South Sudan MVP. MongoDB/Mongoose for operational data; the financial ledger is a separate PostgreSQL database (`packages/financial-core`) per **TDR-001**.

## What's implemented in this foundations phase

- `GET /api/v1/health` — liveness/readiness with per-dependency status.
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh` (rotation + reuse detection), `GET /api/v1/me`.
- JWT access tokens + rotating refresh tokens, RBAC middleware, Zod request validation, centralized error handling, structured (pino) logging with correlation IDs, OpenAPI docs served at `/api/docs`.

## What's deliberately not implemented yet

Wallet, ledger posting, payments, merchant, USSD, reconciliation, admin, and every other business module described in `02_MVP_Functional_Specification.md` — see that document and the Sprint Plan for sequencing. **Ledger posting code specifically is withheld pending approval of TDR-001.**

## Local development

```bash
cp .env.example .env     # edit values as needed
npm install               # run from the monorepo root (npm workspaces)
npm run dev --workspace=api
```

Requires a MongoDB instance reachable at `MONGODB_URI` (see root README / docker-compose for a local one).

## Testing

```bash
npm run test --workspace=api
```

Tests use `mongodb-memory-server` (an in-memory MongoDB) — no external database needed to run the suite.

## Environment variables

See `.env.example`. All values there are local-development placeholders; production secrets are injected by the deployment platform's secrets manager and are never committed.
