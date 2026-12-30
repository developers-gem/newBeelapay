import mongoose from 'mongoose';
import {
  MERCHANT_KYB_STATUS,
  MERCHANT_STATUS,
  MERCHANT_BUSINESS_TYPES,
  MERCHANT_BUSINESS_CATEGORIES,
} from '../constants/merchants.js';

/**
 * Merchant business profile (Module M08). Deliberately NOT a Mongoose
 * `Wallet` document — a merchant's settlement balance lives entirely in the
 * ledger, as `MERCHANT_SETTLEMENT:<merchantId>:<currency>` (see
 * packages/financial-core/src/chartOfAccounts.js), created on approval for
 * every active currency. `ownerUserId` is the existing Beelapay customer
 * who registered this business and who authenticates to the merchant
 * portal/mobile app on its behalf — a merchant has no login credentials of
 * its own in this MVP.
 */
const merchantHistorySchema = new mongoose.Schema(
  {
    kybStatus: { type: String, enum: Object.values(MERCHANT_KYB_STATUS) },
    status: { type: String, enum: Object.values(MERCHANT_STATUS) },
    changedAt: { type: Date, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: null },
  },
  { _id: false },
);

const merchantSchema = new mongoose.Schema(
  {
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    businessName: { type: String, required: true, trim: true },
    businessType: { type: String, enum: MERCHANT_BUSINESS_TYPES, required: true },
    businessCategory: { type: String, enum: MERCHANT_BUSINESS_CATEGORIES, required: true },
    registrationNumber: { type: String, trim: true, default: null }, // business registry number, if any (sole proprietors may have none)
    contactPhone: { type: String, required: true, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true, default: null },
    address: { type: String, trim: true, default: null },

    settlementCurrencies: { type: [String], default: [] }, // currencies this merchant has an activated MERCHANT_SETTLEMENT ledger account for

    kybStatus: { type: String, enum: Object.values(MERCHANT_KYB_STATUS), default: MERCHANT_KYB_STATUS.NOT_SUBMITTED },
    kybDocumentIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'IdentityDocument', default: [] },
    kybReason: { type: String, default: null }, // rejection / additional-info-required reason

    status: { type: String, enum: Object.values(MERCHANT_STATUS), default: MERCHANT_STATUS.PENDING_APPROVAL },

    discountRateBps: { type: Number, default: null }, // null = use MERCHANT_DISCOUNT_RATE_BPS default

    history: { type: [merchantHistorySchema], default: [] },

    approvedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    suspendedAt: { type: Date, default: null },
    suspendedReason: { type: String, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Merchant = mongoose.models.Merchant || mongoose.model('Merchant', merchantSchema);
export default Merchant;
