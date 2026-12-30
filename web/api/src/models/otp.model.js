import mongoose from 'mongoose';

/**
 * One-time-passcode records. The code itself is never stored in plaintext
 * (hashed the same way a password is) so a database read alone cannot leak
 * a usable OTP. Expiry and attempt-count enforce brief items 4 and the
 * "OTP expiry and attempt limits" security requirement.
 */
const otpSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    channel: { type: String, enum: ['phone', 'email'], required: true },
    destination: { type: String, required: true }, // the phone/email it was sent to, for audit
    purpose: {
      type: String,
      enum: ['registration', 'login', 'password_reset', 'pin_reset'],
      required: true,
    },
    codeHash: { type: String, required: true, select: false },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    consumed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

otpSchema.index({ userId: 1, purpose: 1, createdAt: -1 });

export const Otp = mongoose.models.Otp || mongoose.model('Otp', otpSchema);
export default Otp;
