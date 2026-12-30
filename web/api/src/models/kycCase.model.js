import mongoose from 'mongoose';
import { KYC_STATUS } from '../constants/status.js';

const historyEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.values(KYC_STATUS), required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = system/customer action
    note: { type: String, default: null },
  },
  { _id: false },
);

/**
 * One KYC case per customer (a customer re-submitting after rejection or
 * "additional info required" reuses the same case — see
 * KYC_TRANSITIONS in constants/status.js for the allowed state graph).
 * `providerRef`/`providerResult` are populated by the sandbox identity
 * verification provider adapter (services/identityVerification) — never a
 * real vendor's response, per the brief's "do not invent live KYC provider
 * integrations" instruction.
 */
const kycCaseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    status: {
      type: String,
      enum: Object.values(KYC_STATUS),
      default: KYC_STATUS.NOT_SUBMITTED,
    },
    documentIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'IdentityDocument', default: [] },
    submittedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewerNotes: { type: String, default: null },
    providerRef: { type: String, default: null },
    providerResult: { type: mongoose.Schema.Types.Mixed, default: null },
    history: { type: [historyEntrySchema], default: [] },
  },
  { timestamps: true },
);

export const KycCase = mongoose.models.KycCase || mongoose.model('KycCase', kycCaseSchema);
export default KycCase;
