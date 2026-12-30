import mongoose from 'mongoose';

/**
 * A rate record fetched from a rate provider (Module M06). Kept as a
 * history, not just a cached current value, so "stale-rate protection" and
 * audits can both look at exactly which rate record a given quote was built
 * from (see fxQuote.model.js's `rateRecordId`).
 */
const fxRateSchema = new mongoose.Schema(
  {
    baseCurrency: { type: String, required: true, uppercase: true },
    quoteCurrency: { type: String, required: true, uppercase: true },
    // Decimal string, e.g. "1300.00" meaning 1 base = 1300.00 quote.
    midRate: { type: String, required: true },
    source: { type: String, default: 'sandbox' },
    fetchedAt: { type: Date, default: Date.now },
    // Stale-rate protection: a rate record older than this must not be used
    // to build a new quote (see fxRateProvider.js's assertFresh).
    validUntil: { type: Date, required: true },
  },
  { timestamps: true },
);

fxRateSchema.index({ baseCurrency: 1, quoteCurrency: 1, fetchedAt: -1 });

export const FxRate = mongoose.models.FxRate || mongoose.model('FxRate', fxRateSchema);
export default FxRate;
