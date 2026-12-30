import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';
import { Device } from '../../models/device.model.js';
import { RefreshToken } from '../../models/refreshToken.model.js';

/**
 * Shared session/device issuance used by register, login and refresh, so
 * "device registration and session management" (brief item 11) is
 * implemented once and reused — a logical "session" is one refresh-token
 * family tied to one device.
 */
export function msFromDuration(duration) {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]];
  return value * unit;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, phone: user.phone, roles: user.roles, status: user.status },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL },
  );
}

export async function upsertDevice(userId, deviceInfo = {}) {
  const fingerprint = deviceInfo.fingerprint || `unknown-${uuidv4()}`;
  const existing = await Device.findOne({ userId, fingerprint });

  if (existing) {
    existing.lastSeenAt = new Date();
    existing.status = 'active';
    if (deviceInfo.name) existing.name = deviceInfo.name;
    await existing.save();
    return existing;
  }

  return Device.create({
    userId,
    fingerprint,
    name: deviceInfo.name || 'Unknown device',
    platform: deviceInfo.platform || 'unknown',
    status: 'active',
  });
}

export async function issueSession({ user, device, requestMeta = {}, familyId = uuidv4() }) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + msFromDuration(env.JWT_REFRESH_TTL));

  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(rawRefreshToken),
    familyId,
    deviceId: device?.id || null,
    userAgent: requestMeta.userAgent || null,
    ip: requestMeta.ip || null,
    revoked: false,
    expiresAt,
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    expiresIn: msFromDuration(env.JWT_ACCESS_TTL) / 1000,
  };
}

export default { upsertDevice, issueSession, signAccessToken, hashToken, msFromDuration };
