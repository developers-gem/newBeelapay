import mongoose from 'mongoose';
import { BENEFICIARY_TYPE, BENEFICIARY_STATUS } from '../constants/payments.js';

/**
 * A saved payee (Module M07, "Beneficiary management"). An `internal`
 * beneficiary resolves to another Beelapay customer's wallet by phone
 * number at payment time (never stored as a stale wallet id, so a
 * beneficiary stays valid even if the counterparty's wallet set changes).
 * An external beneficiary (bank/SSIPSS, MoMo, mGurush) stores the
 * provider-specific account reference needed to route a payout.
 */
const beneficiarySchema = new mongoose.Schema(
  {
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: Object.values(BENEFICIARY_TYPE), required: true },
    label: { type: String, trim: true, required: true, maxlength: 60 },

    // type === 'internal'
    phone: { type: String, default: null },

    // type === external rail
    accountRef: { type: String, default: null }, // bank account number, or mobile money phone number
    bankCode: { type: String, default: null }, // only for bank_ssipss
    bankName: { type: String, default: null }, // as it was when saved

    currency: { type: String, uppercase: true, minlength: 3, maxlength: 3, required: true },
    status: { type: String, enum: Object.values(BENEFICIARY_STATUS), default: BENEFICIARY_STATUS.ACTIVE },
  },
  { timestamps: true },
);

beneficiarySchema.index({ ownerUserId: 1, status: 1 });

export const Beneficiary = mongoose.models.Beneficiary || mongoose.model('Beneficiary', beneficiarySchema);
export default Beneficiary;
