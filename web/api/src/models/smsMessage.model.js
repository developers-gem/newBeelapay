import mongoose from 'mongoose';
import { SMS_MESSAGE_TYPE, SMS_DELIVERY_STATUS } from '../constants/sms.js';

/**
 * Outbound SMS log (Module M09) — every message the mock SMS gateway was
 * asked to send, regardless of outcome. This is both the audit trail the
 * admin SMS-monitoring view reads and what makes "simulate ... delayed SMS
 * messages" something a test can actually observe and assert on (a
 * `delayed`-mode message is visible here as `status: 'queued'` until its
 * delay elapses, then flips to `delivered`).
 */
const smsMessageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    to: { type: String, required: true },
    type: { type: String, enum: Object.values(SMS_MESSAGE_TYPE), required: true },
    body: { type: String, required: true },

    status: { type: String, enum: Object.values(SMS_DELIVERY_STATUS), default: SMS_DELIVERY_STATUS.QUEUED },
    simulationMode: { type: String, default: 'success' },
    queuedAt: { type: Date, required: true },
    sentAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    failureReason: { type: String, default: null },

    correlationId: { type: String, default: null },
  },
  { timestamps: true },
);

smsMessageSchema.index({ to: 1, createdAt: -1 });

export const SmsMessage = mongoose.models.SmsMessage || mongoose.model('SmsMessage', smsMessageSchema);
export default SmsMessage;
