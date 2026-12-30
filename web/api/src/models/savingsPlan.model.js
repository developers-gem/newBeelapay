import mongoose from 'mongoose';

/** Automatic saving: a fixed amount moved into a child's savings on the same day each month. */
const savingsPlanSchema = new mongoose.Schema(
  {
    savingsWalletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true, unique: true },
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sourceWalletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true },
    amountMinor: { type: String, required: true },
    dayOfMonth: { type: Number, min: 1, max: 31, required: true },
    active: { type: Boolean, default: true },
    nextRunOn: { type: String, required: true }, // 'YYYY-MM-DD', UTC
    lastRunOn: { type: String, default: null },
    lastProblem: { type: String, default: null }, // why the last one did not happen, or null if it did
  },
  { timestamps: true },
);
savingsPlanSchema.index({ active: 1, nextRunOn: 1 });

export const SavingsPlan = mongoose.models.SavingsPlan || mongoose.model('SavingsPlan', savingsPlanSchema);
export default SavingsPlan;
