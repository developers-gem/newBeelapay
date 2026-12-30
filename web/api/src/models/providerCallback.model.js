import mongoose from 'mongoose';

/**
 * Every webhook callback a mock provider delivers is recorded here before
 * it is applied, keyed uniquely on `(provider, eventId)` — this is the
 * callback-replay-protection mechanism (Module M07 security requirement).
 * A second delivery of the same `eventId` (the mock provider's
 * `duplicate_callback` simulation mode, or a real provider's at-least-once
 * delivery guarantee) is recognized here and never re-applied to the
 * payment a second time.
 */
const providerCallbackSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true },
    eventId: { type: String, required: true },
    providerRef: { type: String, required: true, index: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },

    signatureValid: { type: Boolean, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },

    outcome: { type: String, enum: ['applied', 'duplicate', 'unmatched', 'invalid_signature', 'error'], required: true },
    duplicateDeliveryCount: { type: Number, default: 0 },

    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

providerCallbackSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const ProviderCallback = mongoose.models.ProviderCallback || mongoose.model('ProviderCallback', providerCallbackSchema);
export default ProviderCallback;
