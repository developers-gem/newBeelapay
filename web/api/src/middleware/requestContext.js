import { v4 as uuidv4 } from 'uuid';
import { requestStore } from './requestStore.js';
import { childLoggerFor } from '../config/logger.js';

/**
 * Assigns (or propagates, if an upstream channel already set one) a
 * correlationId to every request, attaches a scoped logger, and exposes the
 * id on the response header so a client/ops engineer can correlate a support
 * ticket back to server-side logs.
 *
 * Per 03_System_Architecture_Database_API_Integration.md Section A.4, this
 * correlationId is meant to be carried through to any downstream service
 * call and, eventually, the Ledger Posting Service and its outbox events.
 */
export function requestContext(req, res, next) {
  const incoming = req.headers['x-correlation-id'];
  const correlationId = typeof incoming === 'string' && incoming.length > 0 ? incoming : uuidv4();

  req.correlationId = correlationId;
  req.log = childLoggerFor(correlationId);
  res.setHeader('x-correlation-id', correlationId);

  requestStore.run({ ip: req.ip }, next);
}

export default requestContext;
