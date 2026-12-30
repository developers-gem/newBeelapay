import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../config/logger.js';
import { errors as ledgerErrors } from '@beelapay/financial-core';

/**
 * packages/financial-core throws its own typed errors (LedgerError and
 * subclasses) rather than ApiError, since that package has no HTTP concept
 * — map each one to the right status code here, once, so every route that
 * calls into the Ledger Posting Service gets a meaningful 4xx instead of a
 * generic 500.
 */
const LEDGER_ERROR_STATUS = {
  INSUFFICIENT_FUNDS: 400,
  UNBALANCED_POSTING: 400,
  INVALID_LEGS: 400,
  IDEMPOTENCY_CONFLICT: 409,
  ALREADY_COMPENSATED: 409,
  HOLD_NOT_FOUND: 404,
  TRANSACTION_NOT_FOUND: 404,
};

/** 404 handler — must be registered after all routes. */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      correlationId: req.correlationId,
    },
  });
}

/**
 * Centralized exception handler. Every thrown error (sync or via
 * next(err)/async rejection) ends up here, so error-response shape and
 * logging behavior are defined exactly once.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const log = req.log || logger;
  const correlationId = req.correlationId;

  if (err instanceof ZodError) {
    log.warn({ err: err.flatten() }, 'Validation error');
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        correlationId,
        details: err.flatten(),
      },
    });
  }

  if (err instanceof ledgerErrors.LedgerError) {
    const statusCode = LEDGER_ERROR_STATUS[err.code] || 400;
    const level = statusCode >= 500 ? 'error' : 'warn';
    log[level]({ err, code: err.code }, err.message);
    return res.status(statusCode).json({
      error: { code: err.code, message: err.message, correlationId },
    });
  }

  if (err instanceof ApiError) {
    const level = err.statusCode >= 500 ? 'error' : 'warn';
    log[level]({ err, code: err.code }, err.message);
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        correlationId,
        details: err.details,
      },
    });
  }

  // An id that isn't an id at all, such as /payments/abc: nothing can match it.
  if (err?.name === 'CastError' && err.kind === 'ObjectId') {
    log.warn({ path: err.path }, 'Malformed id');
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found', correlationId } });
  }

  // Unexpected error — log full detail server-side, never leak internals to the client.
  log.error({ err }, 'Unhandled error');
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      correlationId,
    },
  });
}

export default errorHandler;
