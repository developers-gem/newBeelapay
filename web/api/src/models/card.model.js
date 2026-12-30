import mongoose from 'mongoose';
import { CARD_TYPE, CARD_STATUS, CARD_FROZEN_BY, CARD_CLOSE_REASONS } from '../constants/cards.js';

/**
 * A BeelaPay Card. The full card number, security code and card PIN are never
 * stored or even received here: they stay with the card issuer, which is
 * referred to by `issuerCardToken`. Only the last four digits are kept, so
 * the customer can tell their cards apart.
 */
const cardSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.values(CARD_TYPE), required: true },
    // The BeelaPay customer responsible for the card. For an Anaya Card that is the adult, not the child.
    holderUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // What the card spends from: a wallet, or for an Entrepreneurs Card the business (merchant).
    sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null, index: true },
    currency: { type: String, uppercase: true, minlength: 3, maxlength: 3, required: true },

    nameOnCard: { type: String, trim: true, required: true },
    businessName: { type: String, trim: true, default: null },
    last4: { type: String, match: /^\d{4}$/, required: true },
    expiryMonth: { type: Number, required: true },
    expiryYear: { type: Number, required: true },
    issuerCardToken: { type: String, required: true, unique: true },

    status: { type: String, enum: Object.values(CARD_STATUS), default: CARD_STATUS.ISSUED },
    // False once closed. Lets the index below allow one card in use per holder and source, plus any number of closed ones.
    open: { type: Boolean, default: true },
    frozenBy: { type: String, enum: [...Object.values(CARD_FROZEN_BY), null], default: null },
    activatedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    closeReason: { type: String, enum: [...CARD_CLOSE_REASONS, null], default: null },

    // What the holder agreed to pay for the card when ordering it.
    priceMinor: { type: String, default: '0' },

    // This card's own limits. The limits of the wallet it spends from apply as well.
    dailyLimitMinor: { type: String, required: true },
    monthlyLimitMinor: { type: String, required: true },
  },
  { timestamps: true },
);

cardSchema.index({ holderUserId: 1, sourceId: 1, currency: 1 }, { unique: true, partialFilterExpression: { open: true } });

export const Card = mongoose.models.Card || mongoose.model('Card', cardSchema);
export default Card;
