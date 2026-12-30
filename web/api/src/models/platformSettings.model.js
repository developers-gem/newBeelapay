import mongoose from 'mongoose';

const perCurrency = (type) => ({ SSP: { type }, USD: { type } });

/**
 * Prices and lists that staff change themselves. There is one document. A
 * value that is not set falls back to config/platformDefaults.js.
 */
const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'platform' },
    cardPriceMinor: perCurrency(String),
    // Each entry applies from its month ('YYYY-MM') on, until a later one.
    savingsInterest: [{ _id: false, month: { type: String, required: true }, SSP: { type: Number, required: true }, USD: { type: Number, required: true } }],
    banks: {
      type: [{ _id: false, code: { type: String, required: true }, name: { type: String, required: true }, active: { type: Boolean, default: true } }],
      default: undefined,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

export const PlatformSettings = mongoose.models.PlatformSettings || mongoose.model('PlatformSettings', platformSettingsSchema);
export default PlatformSettings;
