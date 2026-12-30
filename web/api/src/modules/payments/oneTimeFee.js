import { User } from '../../models/user.model.js';
import { FamilyMember } from '../../models/familyMember.model.js';
import { FAMILY_MEMBER_STATUS, WALLET_OWNER_TYPE } from '../../constants/finance.js';
import { ONE_TIME_FEE_MINOR } from '../../config/fees.js';

/**
 * The one-time fee on a customer's first successful payment.
 *
 * `User.oneTimeFeePaymentId` names the payment that carries the fee. It is
 * claimed atomically just before that payment is executed, so two payments
 * confirmed at once cannot both charge it, and released if the payment fails
 * or is reversed, so the fee stays due until a payment really succeeds.
 */

/** Moving money to yourself or your own family is not a payment to someone else, so it never triggers the fee. */
export async function isOwnOrFamilyWallet(wallet, userId) {
  if (wallet.ownerType !== WALLET_OWNER_TYPE.FAMILY) return String(wallet.ownerUserId) === String(userId);
  return Boolean(await FamilyMember.findOne({ familyId: wallet.familyId, userId, status: FAMILY_MEMBER_STATUS.ACTIVE }));
}

/** What the customer's next payment would add, as a minor-units string ('0' once it has been paid). */
export async function quoteOneTimeFee(userId, currency) {
  const feeMinor = ONE_TIME_FEE_MINOR[currency] || '0';
  if (feeMinor === '0') return '0';
  const user = await User.findById(userId);
  return !user || user.oneTimeFeePaymentId ? '0' : feeMinor;
}

/** Returns true if this payment is the one that carries the fee. Safe to repeat for the same payment. */
export async function claimOneTimeFee(userId, paymentId) {
  const claimed = await User.findOneAndUpdate({ _id: userId, oneTimeFeePaymentId: null }, { $set: { oneTimeFeePaymentId: paymentId } });
  return Boolean(claimed || (await User.findOne({ _id: userId, oneTimeFeePaymentId: paymentId })));
}

export async function releaseOneTimeFee(userId, paymentId) {
  await User.findOneAndUpdate({ _id: userId, oneTimeFeePaymentId: paymentId }, { $set: { oneTimeFeePaymentId: null } });
}
