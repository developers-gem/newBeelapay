import mongoose from 'mongoose';
import { APPROVAL_TYPE, APPROVAL_STATUS } from '../constants/approvals.js';

/**
 * A pending (or decided) maker-checker request for one sensitive financial
 * operation — Module M10. `payload` carries exactly the body the direct
 * admin endpoint would otherwise have taken (e.g. `{ reason }` for a
 * reversal, `{ amountMinor, reason }` for a refund), so the approval
 * executor can replay it unchanged once decided. `resultSummary` is filled
 * in only on a successful approval, from whatever the underlying service
 * function returned (the reversal/refund transaction id, etc.) — this is
 * also what the audit trail's "approval details" (brief: AUDIT section)
 * is read from.
 */
const approvalRequestSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.values(APPROVAL_TYPE), required: true, index: true },
    entityType: { type: String, required: true }, // 'Transaction' | 'Payment' | 'Wallet' | 'MerchantRefundRequest'
    entityId: { type: String, required: true, index: true },

    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    reason: { type: String, trim: true, required: true },

    status: { type: String, enum: Object.values(APPROVAL_STATUS), default: APPROVAL_STATUS.PENDING, index: true },

    requestedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    requestedByRoles: { type: [String], default: [] },
    requestedIp: { type: String, default: null },
    correlationId: { type: String, required: true },

    decidedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedByRoles: { type: [String], default: [] },
    decidedIp: { type: String, default: null },
    decisionReason: { type: String, default: null },
    decidedAt: { type: Date, default: null },

    resultSummary: { type: mongoose.Schema.Types.Mixed, default: null },
    lastExecutionError: { type: String, default: null },
  },
  { timestamps: true },
);

approvalRequestSchema.index({ status: 1, createdAt: -1 });
approvalRequestSchema.index({ entityType: 1, entityId: 1 });

export const ApprovalRequest = mongoose.models.ApprovalRequest || mongoose.model('ApprovalRequest', approvalRequestSchema);
export default ApprovalRequest;
