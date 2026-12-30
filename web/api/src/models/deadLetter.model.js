import mongoose from 'mongoose';
import { DEAD_LETTER_STATUS, DEAD_LETTER_KIND } from '../constants/payments.js';

/**
 * Dead-letter queue (Module M07 security requirement: "Dead-letter
 * handling. Manual exception recovery."). Anything the automated callback
 * pipeline could not safely apply on its own — an invalid signature, a
 * callback that matches no known/live payment, an unexpected processing
 * error, or a payment stuck past the staleness threshold with no callback
 * ever arriving (the mock provider's `timeout` simulation) — lands here for
 * a human (finance_operator/admin) to inspect and resolve, rather than
 * being silently dropped or endlessly retried against a live payment.
 */
const deadLetterSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: Object.values(DEAD_LETTER_KIND), required: true },
    provider: { type: String, default: null },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: null },
    attempts: { type: Number, default: 1 },

    status: { type: String, enum: Object.values(DEAD_LETTER_STATUS), default: DEAD_LETTER_STATUS.PENDING },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolutionNote: { type: String, default: null },
  },
  { timestamps: true },
);

deadLetterSchema.index({ status: 1, createdAt: -1 });

export const DeadLetter = mongoose.models.DeadLetter || mongoose.model('DeadLetter', deadLetterSchema);
export default DeadLetter;
