import mongoose from 'mongoose';
import { WALLET_STATUS, WALLET_VISIBILITY, WALLET_OWNER_TYPE, WALLET_FROZEN_BY } from '../constants/finance.js';

/**
 * Wallet metadata (Module M04). The Mongo document's own `_id` doubles as
 * the ledger's `ledger_accounts.owner_id` and `wallet_balances.wallet_id`
 * for this wallet's PostgreSQL account — see
 * packages/financial-core/src/chartOfAccounts.js's `walletAccountCode`,
 * which is always called as `walletAccountCode(wallet.id, wallet.currency)`.
 * This file only ever stores metadata and configured limits; the actual
 * balance (available/ledger/pending/held) is never cached here — it is
 * always read live from the Ledger Posting Service (financial-core), per
 * the non-negotiable rule "No direct wallet balance updates outside the
 * financial posting service."
 */
const walletSchema = new mongoose.Schema(
  {
    ownerType: { type: String, enum: Object.values(WALLET_OWNER_TYPE), required: true },
    // Set when ownerType === 'user': this wallet belongs to that individual
    // (a standalone customer, a family master's own wallet, or an attached
    // account's private wallet).
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // Set on every wallet that is part of a family (the shared wallet
    // itself, plus every member's private wallet) so the family's full
    // wallet set is one query — membership alone never grants the master
    // read access to a private wallet's transactions; see
    // family.service.js's authorizeWalletAccess.
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null, index: true },

    visibility: { type: String, enum: Object.values(WALLET_VISIBILITY), required: true },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },

    status: { type: String, enum: Object.values(WALLET_STATUS), default: WALLET_STATUS.PENDING },

    // Configured limits, in integer minor units (strings — never JS
    // numbers; see packages/financial-core/src/money.js). Null = no
    // configured limit (falls back to the country-configuration default
    // applied at enforcement time in walletLimits.js).
    dailyLimitMinor: { type: String, default: null },
    monthlyLimitMinor: { type: String, default: null },

    // Only for ownerType 'savings': whose savings these are, and what for.
    savings: {
      type: new mongoose.Schema(
        {
          childName: { type: String, trim: true, required: true },
          goalName: { type: String, trim: true, required: true },
          targetMinor: { type: String, default: null },
          targetDate: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },

    // Only for ownerType 'savings': the last month ('YYYY-MM') whose interest has been dealt with.
    interestPaidThrough: { type: String, default: null },

    label: { type: String, trim: true, default: null }, // e.g. "My SSP wallet", "Family shared wallet"

    activatedAt: { type: Date, default: null },
    frozenAt: { type: Date, default: null },
    frozenReason: { type: String, default: null },
    frozenBy: { type: String, enum: [...Object.values(WALLET_FROZEN_BY), null], default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

walletSchema.index({ ownerUserId: 1, currency: 1, ownerType: 1 }, { unique: false });

export const Wallet = mongoose.models.Wallet || mongoose.model('Wallet', walletSchema);
export default Wallet;
