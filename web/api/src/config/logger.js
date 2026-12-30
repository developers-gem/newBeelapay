import pino from 'pino';
import { env } from './env.js';

/**
 * Structured (JSON) logging. Every log line can carry a correlationId
 * (attached via requestContext middleware) so a single request's logs can be
 * traced end-to-end across services — see
 * 03_System_Architecture_Database_API_Integration.md Section A.4.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'beelapay-api', version: env.APP_VERSION },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    // Defense in depth: never let a stray log statement leak a secret.
    paths: [
      'req.headers.authorization',
      'password',
      'req.body.password',
      '*.password',
      '*.refreshToken',
      '*.accessToken',
    ],
    censor: '[REDACTED]',
  },
});

export function childLoggerFor(correlationId) {
  return logger.child({ correlationId });
}

export default logger;
