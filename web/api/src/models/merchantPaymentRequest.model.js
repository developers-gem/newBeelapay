import mongoose from 'mongoose';
import { QR_PAYMENT_REQUEST_STATUS } from '../constants/merchants.js';

/**
 * A dynamic QR / payment request (Module M08). `reference` is the unique
 * payment reference the brief asks for — generated once, never reused, and
 * is what both the QR payload and a USSD "pay by merchant code" flow
 * resolve against. Duplicate-payment prevention is enforced by the status
 * transition alone: once `status` leaves ACTIVE (-> PAID), no second
 * Payment can ever be initiated against this request again (checked in
 * qrPayment.service.js before `initiatePayment` is even called).
 */
const merchantPaymentRequestSchema = new mongoose.Schema(
  {
    merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    reference: { type: String, required: true, unique: true }, // unique payment reference (brief item)
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    amountMinor: { type: String, default: null }, // null = customer enters the amount (an "open" request); set = fixed-amount request
    memo: { type: String, default: null },

    status: { type: String, enum: Object.values(QR_PAYMENT_REQUEST_STATUS), default: QR_PAYMENT_REQUEST_STATUS.ACTIVE },
    expiresAt: { type: Date, required: true },

    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null }, // set once paid
    paidAt: { type: Date, default: null },

    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

merchantPaymentRequestSchema.index({ merchantId: 1, createdAt: -1 });

export const MerchantPaymentRequest =
  mongoose.models.MerchantPaymentRequest || mongoose.model('MerchantPaymentRequest', merchantPaymentRequestSchema);
export default MerchantPaymentRequest;
