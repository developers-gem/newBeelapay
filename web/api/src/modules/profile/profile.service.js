import { User } from '../../models/user.model.js';
import { Device } from '../../models/device.model.js';
import { RefreshToken } from '../../models/refreshToken.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { publicProfile } from '../auth/auth.service.js';

/**
 * Customer profile management, device/session management and consent
 * management — brief items 10, 11 and 13.
 */
export async function updateProfile(userId, updates, ctx = {}) {
  const user = await User.findById(userId).select('+pinHash');
  if (!user) throw ApiError.notFound('User not found');

  if (updates.email && updates.email !== user.email) {
    const existing = await User.findOne({ email: updates.email });
    if (existing && existing.id !== userId) {
      throw ApiError.conflict('An account with this email already exists');
    }
    user.emailVerified = false;
  }

  Object.assign(user, updates);
  await user.save();

  await recordAudit({
    actor: { sub: userId },
    action: 'profile.updated',
    entityType: 'User',
    entityId: userId,
    correlationId: ctx.correlationId,
    after: updates,
  });

  return publicProfile(user);
}

export async function listConsents(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  return user.consents || [];
}

export async function setConsent(userId, type, granted, ctx = {}) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');

  const consents = Array.isArray(user.consents) ? [...user.consents] : [];
  const idx = consents.findIndex((c) => c.type === type);
  const entry = { type, granted, recordedAt: new Date() };
  if (idx >= 0) consents[idx] = entry;
  else consents.push(entry);

  user.consents = consents;
  await user.save();

  await recordAudit({
    actor: { sub: userId },
    action: granted ? 'consent.granted' : 'consent.revoked',
    entityType: 'User',
    entityId: userId,
    correlationId: ctx.correlationId,
    after: entry,
  });

  return consents;
}

export async function listDevices(userId) {
  const devices = await Device.find({ userId });
  return devices.map((d) => ({
    id: d.id,
    name: d.name,
    platform: d.platform,
    status: d.status,
    lastSeenAt: d.lastSeenAt,
  }));
}

export async function revokeDevice(userId, deviceId, ctx = {}) {
  const device = await Device.findById(deviceId);
  if (!device || String(device.userId) !== String(userId)) {
    throw ApiError.notFound('Device not found');
  }

  device.status = 'revoked';
  await device.save();

  await RefreshToken.updateMany(
    { deviceId, revoked: false },
    { $set: { revoked: true, revokedReason: 'device_revoked' } },
  );

  await recordAudit({
    actor: { sub: userId },
    action: 'device.revoked',
    entityType: 'Device',
    entityId: deviceId,
    correlationId: ctx.correlationId,
  });

  return true;
}

export default { updateProfile, listConsents, setConsent, listDevices, revokeDevice };
