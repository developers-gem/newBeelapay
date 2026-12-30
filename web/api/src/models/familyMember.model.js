import mongoose from 'mongoose';
import { FAMILY_MEMBER_ROLE, FAMILY_MEMBER_STATUS, SHARED_WALLET_PERMISSIONS } from '../constants/finance.js';

/**
 * One row per (family, user) membership. Spending limits and shared-wallet
 * permissions are per-member, per-currency, so a master can grant different
 * attached members different levels of access to the one shared wallet
 * without any of it touching their private wallets.
 */
const memberLimitSchema = new mongoose.Schema(
  {
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    dailyLimitMinor: { type: String, default: null },
    monthlyLimitMinor: { type: String, default: null },
  },
  { _id: false },
);

const familyMemberSchema = new mongoose.Schema(
  {
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: Object.values(FAMILY_MEMBER_ROLE), required: true },
    status: { type: String, enum: Object.values(FAMILY_MEMBER_STATUS), default: FAMILY_MEMBER_STATUS.ACTIVE },

    // Only meaningful for attached members — what they may do against the
    // family's SHARED wallet specifically. Never implies any access to
    // another member's private wallet.
    sharedWalletPermissions: {
      type: [String],
      enum: Object.values(SHARED_WALLET_PERMISSIONS),
      default: [],
    },
    limits: { type: [memberLimitSchema], default: [] },

    // Account restrictions — a master or admin can restrict an attached
    // member's transaction permissions without removing them from the
    // family (e.g. temporary suspension pending a conversation).
    restrictedTransactionTypes: { type: [String], default: [] },

    joinedAt: { type: Date, default: Date.now },
    removedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

familyMemberSchema.index({ familyId: 1, userId: 1 }, { unique: true });

export const FamilyMember = mongoose.models.FamilyMember || mongoose.model('FamilyMember', familyMemberSchema);
export default FamilyMember;
