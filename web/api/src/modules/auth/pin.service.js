import bcrypt from 'bcryptjs';
import { User } from '../../models/user.model.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { OTP_PURPOSES } from '../../constants/status.js';
import * as otpService from './otp.service.js';
import { recordAudit } from '../../utils/audit.js';
import { sendSecurityAlertSms } from '../../services/sms/smsNotificationService.js';

const PIN_BCRYPT_ROUNDS = 10;

/**
 * Transaction PIN — distinct from the login password (brief item 9:
 * "secure transaction PIN creation and verification"). Rate-limited and
 * lockable independently of the login-lockout counters, since a PIN guards
 * a different action (authorizing a transaction, not signing in).
 */
export async function createOrUpdatePin(userId, pin, ctx = {}) {
  const pinHash = await bcrypt.hash(pin, PIN_BCRYPT_ROUNDS);
  const user = await User.findById(userId).select('+pinHash');
  if (!user) throw ApiError.notFound('User not found');

  const isUpdate = Boolean(user.pinHash);
  user.pinHash = pinHash;
  user.pinFailedAttempts = 0;
  user.pinLockedUntil = null;
  await user.save();

  await recordAudit({
    actor: { sub: userId },
    action: isUpdate ? 'auth.pin.updated' : 'auth.pin.created',
    entityType: 'User',
    entityId: userId,
    correlationId: ctx.correlationId,
  });
  return true;
}

/**
 * The customer-facing PIN set/change. A first PIN needs only a session, but
 * replacing one needs proof beyond it: the current PIN, or (if forgotten) a
 * `pin_reset` code sent to the registered phone. Otherwise anyone holding a
 * stolen session could choose a new PIN and spend.
 */
export async function setPin(userId, { pin, currentPin, resetCode }, ctx = {}) {
  const user = await User.findById(userId).select('+pinHash');
  if (!user) throw ApiError.notFound('User not found');

  if (user.pinHash) {
    if (resetCode) {
      await otpService.verifyOtp({ userId, purpose: OTP_PURPOSES.PIN_RESET, code: resetCode });
    } else if (currentPin) {
      await verifyPin(userId, currentPin, ctx);
    } else {
      throw new ApiError(400, 'CURRENT_PIN_REQUIRED', 'Enter your current PIN, or request a reset code, to change your PIN.');
    }
  }
  return createOrUpdatePin(userId, pin, ctx);
}

export async function verifyPin(userId, pin, ctx = {}) {
  const record = await User.findById(userId).select('+pinHash');

  if (!record || !record.pinHash) {
    throw ApiError.badRequest('No transaction PIN has been set for this account.');
  }

  if (record.pinLockedUntil && new Date(record.pinLockedUntil) > new Date()) {
    throw ApiError.forbidden('PIN is temporarily locked due to too many failed attempts.');
  }

  const valid = await bcrypt.compare(pin, record.pinHash);

  if (!valid) {
    record.pinFailedAttempts = (record.pinFailedAttempts || 0) + 1;
    let justLocked = false;
    if (record.pinFailedAttempts >= env.PIN_MAX_ATTEMPTS) {
      record.pinLockedUntil = new Date(Date.now() + env.PIN_LOCKOUT_MINUTES * 60 * 1000);
      record.pinFailedAttempts = 0;
      justLocked = true;
    }
    await record.save();
    if (justLocked) {
      // Module M09 — "Security alerts". Best-effort: never let a
      // notification failure mask the real PIN-lockout error below.
      await sendSecurityAlertSms({
        userId,
        to: record.phone,
        message: `Your transaction PIN was locked for ${env.PIN_LOCKOUT_MINUTES} minutes after too many incorrect attempts.`,
        correlationId: ctx.correlationId,
      }).catch(() => {});
    }
    await recordAudit({
      actor: { sub: userId },
      action: 'auth.pin.verify_failed',
      entityType: 'User',
      entityId: userId,
      correlationId: ctx.correlationId,
    });
    // A distinct code, so clients can tell a mistyped PIN from an expired session.
    throw new ApiError(401, 'INCORRECT_PIN', 'Incorrect PIN.');
  }

  record.pinFailedAttempts = 0;
  record.pinLockedUntil = null;
  await record.save();
  return true;
}

export default { createOrUpdatePin, setPin, verifyPin };
