import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User } from '../../models/user.model.js';
import { RefreshToken } from '../../models/refreshToken.model.js';
import { ACCOUNT_STATUS, KYC_STATUS } from '../../constants/status.js';
import { ADMIN_PORTAL_ROLES, ROLES, isStaff } from '../../constants/roles.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';

const BCRYPT_ROUNDS = 12;
const newPassword = () => crypto.randomBytes(12).toString('base64url');

export function serializeStaff(user) {
  return {
    id: user.id,
    phone: user.phone,
    email: user.email || null,
    legalName: user.legalName,
    status: user.status,
    roles: user.roles.filter((r) => ADMIN_PORTAL_ROLES.includes(r)),
    lastActiveAt: user.lastActiveAt || null,
    createdAt: user.createdAt,
  };
}

const audit = (action, user, ctx, before, after) =>
  recordAudit({ actor: ctx.actor ?? null, action, entityType: 'User', entityId: user.id, correlationId: ctx.correlationId, before, after });

/** Nobody can lock themselves out or lower their own access, so an active super admin always remains. */
function assertNotSelf(user, ctx) {
  if (ctx.actor && String(user.id) === String(ctx.actor.sub)) {
    throw ApiError.forbidden('You can’t change your own staff account here. Ask another super admin.');
  }
}

async function signOutEverywhere(user, reason) {
  await RefreshToken.updateMany({ userId: user.id, revoked: false }, { $set: { revoked: true, revokedReason: reason } });
}

export async function listStaff() {
  const users = await User.find({ roles: { $in: ADMIN_PORTAL_ROLES } }).sort({ createdAt: 1 });
  return users.map(serializeStaff);
}

/** Creates a ready-to-use account. Without a `password`, a random one comes back, once. */
export async function createStaff({ phone, legalName, email, roles, password, residenceCountry = 'SS' }, ctx = {}) {
  if (await User.findOne({ phone })) {
    throw ApiError.conflict('Someone already has an account with this phone number. Find them under All users to give them a role.');
  }
  if (email && (await User.findOne({ email }))) {
    throw ApiError.conflict('Someone already has an account with this email address.');
  }
  const chosen = password || newPassword();
  const user = await User.create({
    phone,
    legalName,
    email,
    residenceCountry,
    passwordHash: await bcrypt.hash(chosen, BCRYPT_ROUNDS),
    phoneVerified: true,
    status: ACCOUNT_STATUS.ACTIVE,
    kycStatus: KYC_STATUS.NOT_SUBMITTED,
    roles,
  });
  await audit('staff.created', user, ctx, null, { roles });
  return { staff: serializeStaff(user), password: password ? undefined : chosen };
}

/** Replaces someone's staff roles and leaves their customer or merchant roles alone. */
export async function setStaffRoles(userId, roles, ctx = {}) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  assertNotSelf(user, ctx);
  if (roles.length && !user.phoneVerified) {
    throw ApiError.conflict('This person has not finished signing up, so their phone number is not confirmed.');
  }

  const before = user.roles.filter((r) => ADMIN_PORTAL_ROLES.includes(r));
  const others = user.roles.filter((r) => !ADMIN_PORTAL_ROLES.includes(r));
  user.roles = [...others, ...roles];
  // Without any role left the account becomes an ordinary customer account.
  if (!user.roles.length) user.roles = [ROLES.CUSTOMER];
  await user.save();
  await audit('staff.roles_changed', user, ctx, { roles: before }, { roles });
  return serializeStaff(user);
}

/** Staff only: a customer's password is theirs, and they can reset it by phone. */
export async function resetStaffPassword(userId, ctx = {}) {
  const user = await User.findById(userId);
  if (!user || !isStaff(user.roles)) throw ApiError.notFound('Staff member not found');
  assertNotSelf(user, ctx);

  const password = newPassword();
  user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.failedLoginAttempts = 0;
  user.loginLockedUntil = null;
  await user.save();
  await signOutEverywhere(user, 'password_reset');
  await audit('staff.password_reset', user, ctx);
  return { password };
}

/**
 * Creates the first super admin from the server's settings. Does nothing once
 * any super admin exists, so changing the settings later has no effect.
 */
export async function ensureFirstSuperAdmin({ phone, password, name }) {
  if (!phone || !password) return { created: false, reason: 'not_configured' };
  if (await User.findOne({ roles: ROLES.SUPER_ADMIN })) return { created: false, reason: 'exists' };
  // Never take over an account somebody else signed up for.
  if (await User.findOne({ phone })) return { created: false, reason: 'phone_taken' };
  await createStaff({ phone, password, legalName: name, roles: [ROLES.SUPER_ADMIN] }, { correlationId: 'startup' });
  return { created: true };
}
