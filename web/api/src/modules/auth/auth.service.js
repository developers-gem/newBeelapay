import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { User } from '../../models/user.model.js';
import { RefreshToken } from '../../models/refreshToken.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';
import { ACCOUNT_STATUS, KYC_STATUS } from '../../constants/status.js';
import { ROLES } from '../../constants/roles.js';
import { recordAudit } from '../../utils/audit.js';
import * as otpService from './otp.service.js';
import * as sessionService from './session.service.js';
import { sendRegistrationConfirmationSms } from '../../services/sms/smsNotificationService.js';

const BCRYPT_ROUNDS = 12;

function publicProfile(user) {
  return {
    id: user.id,
    phone: user.phone,
    email: user.email,
    legalName: user.legalName,
    residenceCountry: user.residenceCountry,
    preferredLanguage: user.preferredLanguage,
    phoneVerified: user.phoneVerified,
    emailVerified: user.emailVerified,
    kycTier: user.kycTier,
    kycStatus: user.kycStatus,
    status: user.status,
    roles: user.roles,
    hasPin: Boolean(user.pinHash),
  };
}

// ---------------------------------------------------------------------------
// Registration (phone required; email optional — brief items 1-2)
// ---------------------------------------------------------------------------

export async function register({ phone, legalName, email, residenceCountry, password }, ctx = {}) {
  const existing = await User.findOne({ phone });
  if (existing) {
    throw ApiError.conflict('An account with this phone number already exists');
  }

  if (email) {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      throw ApiError.conflict('An account with this email already exists');
    }
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({
    phone,
    legalName,
    email,
    residenceCountry,
    passwordHash,
    status: ACCOUNT_STATUS.PENDING,
    roles: [ROLES.CUSTOMER],
    phoneVerified: false,
    emailVerified: false,
    kycStatus: KYC_STATUS.NOT_SUBMITTED,
    failedLoginAttempts: 0,
    pinFailedAttempts: 0,
  });

  const otpResult = await otpService.requestOtp({
    userId: user.id,
    channel: 'phone',
    destination: phone,
    purpose: 'registration',
    newAccount: true,
  });

  await recordAudit({
    actor: null,
    action: 'auth.register.initiated',
    entityType: 'User',
    entityId: user.id,
    correlationId: ctx.correlationId,
  });

  return { userId: user.id, phone: user.phone, otpSent: otpResult.sent, devCode: otpResult.devCode };
}

// ---------------------------------------------------------------------------
// OTP request / verify (brief item 3)
// ---------------------------------------------------------------------------

export async function requestOtpForPhone({ phone, purpose }) {
  const user = await User.findOne({ phone });
  if (!user) {
    // Do not reveal whether the phone number is registered.
    return { sent: true };
  }

  const result = await otpService.requestOtp({
    userId: user.id,
    channel: 'phone',
    destination: phone,
    purpose,
    newAccount: !user.phoneVerified,
  });
  return result;
}

export async function verifyOtpAndAuthenticate({ phone, code, purpose, device, requestMeta }, ctx = {}) {
  const user = await User.findOne({ phone }).select('+pinHash'); // publicProfile's hasPin needs it
  if (!user) {
    throw ApiError.badRequest('No account found for this phone number.');
  }

  await otpService.verifyOtp({ userId: user.id, purpose, code });

  if (purpose === 'registration') {
    user.phoneVerified = true;
    if (user.status === ACCOUNT_STATUS.PENDING) user.status = ACCOUNT_STATUS.ACTIVE;
    user.lastActiveAt = new Date();
    await user.save();
    await sendRegistrationConfirmationSms({ userId: user.id, to: user.phone, legalName: user.legalName, correlationId: ctx.correlationId });
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw ApiError.forbidden(`Account is ${user.status} and cannot sign in.`);
  }

  const deviceRecord = await sessionService.upsertDevice(user.id, device);
  const session = await sessionService.issueSession({ user, device: deviceRecord, requestMeta });

  await recordAudit({
    actor: { sub: user.id, roles: user.roles },
    action: purpose === 'registration' ? 'auth.register.completed' : 'auth.login.otp_success',
    entityType: 'User',
    entityId: user.id,
    correlationId: ctx.correlationId,
  });

  return { ...session, profile: publicProfile(user) };
}

// ---------------------------------------------------------------------------
// Password login, with lockout (brief items 4, 5; security: account lockout)
// ---------------------------------------------------------------------------

export async function login({ phone, password, device, requestMeta }, ctx = {}) {
  const user = await User.findOne({ phone }).select('+passwordHash +pinHash');

  if (!user) {
    throw ApiError.unauthorized('Invalid phone number or password');
  }

  if (user.loginLockedUntil && new Date(user.loginLockedUntil) > new Date()) {
    throw ApiError.forbidden('Account temporarily locked due to too many failed login attempts.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);

  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= env.LOGIN_MAX_ATTEMPTS) {
      user.loginLockedUntil = new Date(Date.now() + env.LOGIN_LOCKOUT_MINUTES * 60 * 1000);
      user.failedLoginAttempts = 0;
      await recordAudit({
        actor: null,
        action: 'auth.login.locked',
        entityType: 'User',
        entityId: user.id,
        correlationId: ctx.correlationId,
      });
    }
    await user.save();
    await recordAudit({
      actor: null,
      action: 'auth.login.failed',
      entityType: 'User',
      entityId: user.id,
      correlationId: ctx.correlationId,
    });
    throw ApiError.unauthorized('Invalid phone number or password');
  }

  if (!user.phoneVerified) {
    throw ApiError.forbidden('Phone number not yet verified. Complete registration first.');
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw ApiError.forbidden(`Account is ${user.status} and cannot sign in.`);
  }

  user.failedLoginAttempts = 0;
  user.loginLockedUntil = null;
  user.lastActiveAt = new Date();
  await user.save();

  const deviceRecord = await sessionService.upsertDevice(user.id, device);
  const session = await sessionService.issueSession({ user, device: deviceRecord, requestMeta });

  await recordAudit({
    actor: { sub: user.id, roles: user.roles },
    action: 'auth.login.success',
    entityType: 'User',
    entityId: user.id,
    correlationId: ctx.correlationId,
  });

  return { ...session, profile: publicProfile(user) };
}

// ---------------------------------------------------------------------------
// Refresh-token rotation with reuse detection (brief items 6, 7)
// ---------------------------------------------------------------------------

export async function refresh({ refreshToken, requestMeta }, ctx = {}) {
  const tokenHash = sessionService.hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    throw ApiError.unauthorized('Invalid refresh token');
  }

  if (stored.revoked) {
    await RefreshToken.updateMany({ familyId: stored.familyId }, { $set: { revoked: true, revokedReason: 'reuse_detected' } });
    await recordAudit({
      actor: null,
      action: 'auth.refresh.reuse_detected',
      entityType: 'User',
      entityId: String(stored.userId),
      correlationId: ctx.correlationId,
    });
    throw ApiError.unauthorized('Refresh token reuse detected; session revoked');
  }

  if (new Date(stored.expiresAt) < new Date()) {
    throw ApiError.unauthorized('Refresh token expired');
  }

  const user = await User.findById(stored.userId);
  if (user?.status !== ACCOUNT_STATUS.ACTIVE) {
    await RefreshToken.updateMany({ familyId: stored.familyId }, { $set: { revoked: true, revokedReason: 'account_not_active' } });
    throw new ApiError(401, 'ACCOUNT_NOT_ACTIVE', 'This account is not active. Please contact support.');
  }

  user.lastActiveAt = new Date();
  await user.save();

  const newRawToken = crypto.randomBytes(48).toString('hex');

  stored.revoked = true;
  stored.revokedReason = 'rotated';
  stored.replacedByHash = sessionService.hashToken(newRawToken);
  await stored.save();

  await RefreshToken.create({
    userId: stored.userId,
    tokenHash: sessionService.hashToken(newRawToken),
    familyId: stored.familyId,
    deviceId: stored.deviceId,
    userAgent: requestMeta?.userAgent || stored.userAgent,
    ip: requestMeta?.ip || stored.ip,
    revoked: false,
    expiresAt: new Date(Date.now() + sessionService.msFromDuration(env.JWT_REFRESH_TTL)),
  });

  const accessToken = sessionService.signAccessToken(user);

  return {
    accessToken,
    refreshToken: newRawToken,
    expiresIn: sessionService.msFromDuration(env.JWT_ACCESS_TTL) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Logout — revokes only the current session's family (brief item 4)
// ---------------------------------------------------------------------------

export async function logout({ refreshToken }, ctx = {}) {
  const tokenHash = sessionService.hashToken(refreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });
  if (!stored) return true; // already gone — logout is idempotent

  await RefreshToken.updateMany({ familyId: stored.familyId }, { $set: { revoked: true, revokedReason: 'logout' } });
  await recordAudit({
    actor: { sub: String(stored.userId) },
    action: 'auth.logout',
    entityType: 'User',
    entityId: String(stored.userId),
    correlationId: ctx.correlationId,
  });
  return true;
}

// ---------------------------------------------------------------------------
// Forgot / reset password (brief item 8)
// ---------------------------------------------------------------------------

export async function forgotPassword({ phone }) {
  const user = await User.findOne({ phone });
  if (!user) return { sent: true }; // never reveal whether the account exists

  return otpService.requestOtp({
    userId: user.id,
    channel: 'phone',
    destination: phone,
    purpose: 'password_reset',
  });
}

export async function resetPassword({ phone, code, newPassword }, ctx = {}) {
  const user = await User.findOne({ phone });
  if (!user) {
    throw ApiError.badRequest('No account found for this phone number.');
  }

  await otpService.verifyOtp({ userId: user.id, purpose: 'password_reset', code });

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.failedLoginAttempts = 0;
  user.loginLockedUntil = null;
  await user.save();

  // Force re-authentication everywhere — a password reset must not leave
  // old sessions valid (e.g. if the reset was triggered by a compromise).
  await RefreshToken.updateMany(
    { userId: user.id, revoked: false },
    { $set: { revoked: true, revokedReason: 'password_reset' } },
  );

  await recordAudit({
    actor: { sub: user.id },
    action: 'auth.password_reset.completed',
    entityType: 'User',
    entityId: user.id,
    correlationId: ctx.correlationId,
  });

  return true;
}

/** Changes the password of someone who is signed in, and signs them out on every device. */
export async function changePassword(userId, { currentPassword, newPassword }, ctx = {}) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User not found');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.badRequest('The current password is wrong.');
  }
  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();
  await RefreshToken.updateMany(
    { userId: user.id, revoked: false },
    { $set: { revoked: true, revokedReason: 'password_changed' } },
  );
  await recordAudit({
    actor: { sub: user.id, roles: user.roles },
    action: 'auth.password_changed',
    entityType: 'User',
    entityId: user.id,
    correlationId: ctx.correlationId,
  });
}

export async function getProfile(userId) {
  const user = await User.findById(userId).select('+pinHash');
  if (!user) {
    throw ApiError.notFound('User not found');
  }
  return publicProfile(user);
}

export { publicProfile };
