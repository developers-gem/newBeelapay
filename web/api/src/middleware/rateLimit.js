import rateLimit from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

/**
 * Coarse IP-based throttling for the endpoints most attractive to brute
 * force / enumeration (OTP request, login, password reset request). This is
 * in addition to, not instead of, the application-level OTP attempt/cooldown
 * and login-lockout controls in otp.service.js / auth.service.js.
 *
 * Disabled in the test environment: express-rate-limit's in-memory store is
 * shared for the lifetime of the Express app, and the test suite's app
 * instance is reused across many requests within the same test file/minute,
 * which would otherwise make unrelated tests fail once the window's request
 * budget is exhausted. The account-lockout / OTP-attempt-limit controls
 * (which this middleware supplements, not replaces) are still fully
 * exercised by the test suite either way.
 */
function makeLimiter({ windowMs, max, message }) {
  if (env.NODE_ENV === 'test') {
    return (req, res, next) => next();
  }
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => next(ApiError.badRequest(message)),
  });
}

export const otpRequestLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 5,
  message: 'Too many verification code requests. Please wait a minute and try again.',
});

export const loginLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Too many login attempts from this network. Please wait a minute and try again.',
});

export const passwordResetLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 5,
  message: 'Too many password reset requests. Please wait a minute and try again.',
});

export const enquiryLimiter = makeLimiter({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: 'Too many messages from this network. Please wait a few minutes and try again.',
});

// SECURITY HARDENING (QA/security audit): before this, only OTP request,
// login and password-reset had any throttling — every other endpoint
// (refresh, PIN verify, payment initiation, admin reads, etc.) had no
// rate limit at all beyond the app-level attempt counters those three
// specific flows already have. This is a coarse, generous, IP-based
// backstop against brute force / scripted abuse / basic DoS across the
// whole authenticated API surface — it is not meant to be tight enough to
// replace any endpoint-specific control, only to ensure no endpoint is
// completely unthrottled. Mounted globally in app.js ahead of every router
// except health (liveness probes) and the payment-provider webhook intake
// (already protected by HMAC signature verification + replay detection,
// and typically called from a small, trusted set of provider IPs).
export const generalApiLimiter = makeLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: 'Too many requests from this network. Please wait a minute and try again.',
});

export default { otpRequestLimiter, loginLimiter, passwordResetLimiter, enquiryLimiter, generalApiLimiter };
