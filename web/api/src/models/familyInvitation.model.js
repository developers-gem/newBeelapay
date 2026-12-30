import mongoose from 'mongoose';
import { FAMILY_INVITATION_STATUS, FAMILY_MEMBER_ROLE } from '../constants/finance.js';

/**
 * An invitation to join a family as an attached account. Only the raw
 * token's SHA-256 hash is stored (mirrors refreshToken.model.js's
 * tokenHash pattern) — the raw token is sent to the invitee out-of-band
 * (SMS in production; returned directly in the sandbox/dev response for
 * this MVP, matching the OTP dev-code convention already used elsewhere).
 */
const familyInvitationSchema = new mongoose.Schema(
  {
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', required: true, index: true },
    invitedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    phone: { type: String, required: true, trim: true },
    role: { type: String, enum: Object.values(FAMILY_MEMBER_ROLE), default: FAMILY_MEMBER_ROLE.ATTACHED },

    tokenHash: { type: String, required: true, select: false },
    status: { type: String, enum: Object.values(FAMILY_INVITATION_STATUS), default: FAMILY_INVITATION_STATUS.PENDING },

    acceptedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    respondedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

familyInvitationSchema.index({ familyId: 1, phone: 1, status: 1 });

export const FamilyInvitation =
  mongoose.models.FamilyInvitation || mongoose.model('FamilyInvitation', familyInvitationSchema);
export default FamilyInvitation;
