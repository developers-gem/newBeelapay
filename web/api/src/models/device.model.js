import mongoose from 'mongoose';

/**
 * A registered device/browser, per brief item 11 ("device registration and
 * session management"). A device can have at most one active refresh-token
 * family at a time in this foundations phase (one login per device); the
 * family is what actually gets revoked on logout/compromise, with the
 * device record giving the user/support a human-readable list to act on.
 */
const deviceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fingerprint: { type: String, required: true, index: true },
    name: { type: String, default: 'Unknown device' },
    platform: { type: String, enum: ['web', 'android', 'ios', 'ussd', 'unknown'], default: 'unknown' },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

deviceSchema.index({ userId: 1, fingerprint: 1 }, { unique: true });

export const Device = mongoose.models.Device || mongoose.model('Device', deviceSchema);
export default Device;
