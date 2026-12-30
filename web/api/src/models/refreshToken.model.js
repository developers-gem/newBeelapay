import mongoose from 'mongoose';

/**
 * Refresh-token rotation with reuse detection, now carrying device/session
 * metadata so "list my active sessions" / "revoke this session" (brief
 * item 11) can be implemented against the same record rather than a
 * separate parallel table that could drift out of sync.
 *
 * Rotation pattern: each issued refresh token belongs to a "family"
 * (one family == one logical session, tied to one device). Rotating
 * consumes the current token and issues a new one in the same family. If an
 * already-rotated token is presented again, that is a signal of token theft
 * or reuse, and the entire family is revoked, forcing re-authentication.
 */
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Device', default: null },
    userAgent: { type: String, default: null },
    ip: { type: String, default: null },
    revoked: { type: Boolean, default: false },
    revokedReason: { type: String, default: null }, // 'logout' | 'reuse_detected' | 'device_revoked' | 'password_reset'
    replacedByHash: { type: String, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export const RefreshToken =
  mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
export default RefreshToken;
