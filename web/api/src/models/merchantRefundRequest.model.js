import mongoose from 'mongoose';
import { REFUND_REQUEST_STATUS } from '../constants/merchants.js';

/**
 * A merchant-initiated refund request on one of its settled payments
 * (brief: "Refund request workflow"). Never auto-approved — a
 * finance_operator/admin/super_admin reviews and, if approved, triggers the
 * same `adminRefundPayment` the M07 admin console already uses (so the
 * actual money movement goes through the one approved refund code path;
 * this model only tracks the merchant's request and its outcome).
 */
const merchantRefundRequestSchema = new mongoose.Schema(
  {
    merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true },
    amountMinor: { type: String, required: true },
    reason: { type: String, required: true },

    status: { type: String, enum: Object.values(REFUND_REQUEST_STATUS), default: REFUND_REQUEST_STATUS.PENDING },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decisionNote: { type: String, default: null },

    requestedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

merchantRefundRequestSchema.index({ merchantId: 1, createdAt: -1 });

export const MerchantRefundRequest =
  mongoose.models.MerchantRefundRequest || mongoose.model('MerchantRefundRequest', merchantRefundRequestSchema);
export default MerchantRefundRequest;
