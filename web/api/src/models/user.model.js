import mongoose from 'mongoose';
import { ROLES } from '../constants/roles.js';
import { ACCOUNT_STATUS, KYC_STATUS } from '../constants/status.js';

/**
 * Customer/user model — Module M01 (Identity & Customer) + the KYC status
 * field for M02. Full per-entity breakdowns (identityDocuments, devices,
 * relationships) live in their own collections; this is the core identity
 * record.
 */
const consentSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    granted: { type: Boolean, required: true },
    recordedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true, sparse: true, index: true },
    legalName: { type: String, required: true, trim: true },
    residenceCountry: { type: String, required: true, minlength: 2, maxlength: 2, uppercase: true },
    preferredLanguage: { type: String, default: 'en' },

    passwordHash: { type: String, required: true, select: false },

    phoneVerified: { type: Boolean, default: false },
    emailVerified: { type: Boolean, default: false },

    // Transaction PIN — separate from the login password, per Section 9 of
    // the brief ("secure transaction PIN creation and verification").
    pinHash: { type: String, select: false, default: null },
    pinFailedAttempts: { type: Number, default: 0 },
    pinLockedUntil: { type: Date, default: null },

    // Login lockout controls (brute-force defense).
    failedLoginAttempts: { type: Number, default: 0 },
    loginLockedUntil: { type: Date, default: null },

    kycTier: { type: String, enum: ['TIER_0', 'TIER_1'], default: 'TIER_0' },
    kycStatus: {
      type: String,
      enum: Object.values(KYC_STATUS),
      default: KYC_STATUS.NOT_SUBMITTED,
    },

    status: {
      type: String,
      enum: Object.values(ACCOUNT_STATUS),
      default: ACCOUNT_STATUS.PENDING,
    },

    roles: { type: [String], enum: Object.values(ROLES), default: [ROLES.CUSTOMER] },

    // The payment that carried the one-time fee; null while the fee is still due (modules/payments/oneTimeFee.js).
    oneTimeFeePaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },

    // Last sign-in or session renewal, so accurate to about 15 minutes.
    lastActiveAt: { type: Date, default: null },

    consents: { type: [consentSchema], default: [] },
  },
  { timestamps: true },
);

userSchema.index({ createdAt: -1 });
userSchema.index({ roles: 1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
