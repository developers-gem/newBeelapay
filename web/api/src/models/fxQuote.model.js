import mongoose from 'mongoose';
import { FX_QUOTE_STATUS } from '../constants/finance.js';

/**
 * A quote locks in a rate (plus Beelapay's spread and fee) for a bounded
 * time so the customer sees, and can act on, a guaranteed recipient
 * amount — Module M06's "quote expiration" and "quote locking"
 * requirements. All amounts are integer minor-unit strings (never JS
 * numbers), consistent with packages/financial-core/src/money.js.
 */
const fxQuoteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rateRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'FxRate', required: true },

    sourceCurrency: { type: String, required: true, uppercase: true },
    targetCurrency: { type: String, required: true, uppercase: true },

    sourceAmountMinor: { type: String, required: true },
    midRate: { type: String, required: true }, // the FxRate.midRate this quote was built from
    spreadBps: { type: Number, required: true }, // basis points applied against the mid rate
    effectiveRate: { type: String, required: true }, // midRate adjusted by spread — what the customer actually gets
    feeMinor: { type: String, required: true }, // flat fee, in sourceCurrency minor units
    targetAmountMinor: { type: String, required: true }, // the guaranteed recipient amount this quote promises

    status: { type: String, enum: Object.values(FX_QUOTE_STATUS), default: FX_QUOTE_STATUS.ACTIVE },
    expiresAt: { type: Date, required: true },
    lockedAt: { type: Date, default: null },
    lockedUntil: { type: Date, default: null },
    consumedAt: { type: Date, default: null },
    // The ledger transaction (UUID, PostgreSQL) that executed this quote's conversion, once consumed.
    ledgerTransactionId: { type: String, default: null },
  },
  { timestamps: true },
);

fxQuoteSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const FxQuote = mongoose.models.FxQuote || mongoose.model('FxQuote', fxQuoteSchema);
export default FxQuote;
