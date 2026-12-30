import mongoose from 'mongoose';
import { DEFAULT_LIMITS } from '../config/countryConfig.js';

/**
 * A Family groups one master account holder with their attached accounts
 * and (optionally) a shared wallet (Module M03). The master-vs-private
 * access boundary itself is NOT encoded here — it is enforced in
 * family.service.js by never granting the master a route to an attached
 * member's private wallet; this document is just the grouping + config.
 */
const familySchema = new mongoose.Schema(
  {
    masterUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, trim: true, default: null },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
    maxAttachedAccounts: { type: Number, default: DEFAULT_LIMITS.maxAttachedAccountsPerFamily },
    sharedWalletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', default: null },
  },
  { timestamps: true },
);

export const Family = mongoose.models.Family || mongoose.model('Family', familySchema);
export default Family;
