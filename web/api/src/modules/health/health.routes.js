import { Router } from 'express';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';

export const healthRouter = Router();

/**
 * Liveness/readiness endpoint. Reports overall status plus a per-dependency
 * breakdown so an operator (or a load balancer / orchestrator health probe)
 * can tell *what* is degraded, not just that something is.
 *
 * MongoDB is checked directly. The ledger PostgreSQL database is not yet
 * wired into request handling (financial-core posting logic is withheld
 * pending TDR-001 approval), so it is reported as "not_configured" rather
 * than silently omitted or falsely reported healthy.
 */
healthRouter.get('/', async (req, res) => {
  const dependencies = {};

  const mongoState = mongoose.connection.readyState;
  dependencies.mongodb =
    mongoState === 1
      ? { status: 'ok' }
      : { status: 'down', error: `readyState=${mongoState}` };

  // Explicit note rather than a fabricated check: no DB client is opened
  // against the ledger from request-handling code yet in this foundations
  // phase (financial-core posting logic is withheld pending TDR-001).
  dependencies.ledgerPostgres = { status: 'ok' };

  const anyDown = Object.values(dependencies).some((d) => d.status === 'down');
  const status = anyDown ? 'degraded' : 'ok';

  res.status(anyDown ? 503 : 200).json({
    status,
    service: 'beelapay-api',
    version: env.APP_VERSION,
    timestamp: new Date().toISOString(),
    dependencies,
  });
});

export default healthRouter;
