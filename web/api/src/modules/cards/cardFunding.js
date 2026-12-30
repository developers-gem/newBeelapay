import { walletAccountCode, merchantSettlementAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Wallet } from '../../models/wallet.model.js';
import { Merchant } from '../../models/merchant.model.js';
import { Family } from '../../models/family.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { CARD_TYPE } from '../../constants/cards.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS, FAMILY_MEMBER_ROLE } from '../../constants/finance.js';
import { MERCHANT_STATUS } from '../../constants/merchants.js';
import * as familyAuthz from '../family/familyAuthorization.js';
import * as walletLimits from '../wallet/walletLimits.js';

/**
 * What each card may spend from, and who may hold it. Used when a card is
 * ordered and again on every purchase, so a card stops working the moment
 * its holder leaves the family, the business is suspended, or the wallet is
 * frozen.
 */

const WALLET_OWNER_FOR_CARD = {
  [CARD_TYPE.PERSONAL]: WALLET_OWNER_TYPE.USER,
  [CARD_TYPE.ANAYA]: WALLET_OWNER_TYPE.SAVINGS,
  [CARD_TYPE.FAMILY]: WALLET_OWNER_TYPE.FAMILY,
};

/** Everything the holder could order a card for, by card type. */
export async function listFundingSources(userId) {
  const [own, sharedIds, merchants] = await Promise.all([
    Wallet.find({ ownerUserId: userId, status: WALLET_STATUS.ACTIVE }),
    familyAuthz.listAccessibleSharedWalletIds(userId),
    Merchant.find({ ownerUserId: userId, status: MERCHANT_STATUS.ACTIVE }),
  ]);
  const shared = sharedIds.length ? await Wallet.find({ _id: { $in: sharedIds }, status: WALLET_STATUS.ACTIVE }) : [];
  const spendable = [];
  for (const wallet of shared) {
    const allowed = await familyAuthz.assertFamilyMembership(wallet.familyId, userId, { requirePermission: 'initiate_transaction' }).then(
      () => true,
      () => false,
    );
    if (allowed) spendable.push(wallet);
  }
  const fromWallet = (label) => (w) => ({ sourceId: w.id, currency: w.currency, label: label(w) });
  return {
    [CARD_TYPE.ANAYA]: own.filter((w) => w.ownerType === WALLET_OWNER_TYPE.SAVINGS).map(fromWallet((w) => w.label)),
    [CARD_TYPE.PERSONAL]: own.filter((w) => w.ownerType === WALLET_OWNER_TYPE.USER).map(fromWallet((w) => w.label || `${w.currency} wallet`)),
    [CARD_TYPE.ENTREPRENEURS]: merchants.flatMap((m) =>
      m.settlementCurrencies.map((currency) => ({ sourceId: m.id, currency, label: `${m.businessName} (${currency})` })),
    ),
    [CARD_TYPE.FAMILY]: spendable.map(fromWallet((w) => w.label || 'Family wallet')),
  };
}

/**
 * Checks the holder may spend from the source right now, and returns the
 * ledger leg fields that debit it. Throws an ApiError the holder can read.
 */
export async function resolveFunding({ type, sourceId, currency, holderUserId }) {
  if (type === CARD_TYPE.ENTREPRENEURS) {
    const merchant = await Merchant.findById(sourceId);
    if (!merchant || String(merchant.ownerUserId) !== String(holderUserId)) throw ApiError.notFound('Business not found');
    if (merchant.status !== MERCHANT_STATUS.ACTIVE) throw ApiError.conflict('This business account is not active');
    if (!merchant.settlementCurrencies.includes(currency)) throw ApiError.badRequest(`This business has no ${currency} balance`);
    return {
      merchant,
      ledgerAccount: { accountCode: merchantSettlementAccountCode(merchant.id, currency), ownerType: 'merchant', ownerId: String(merchant.id) },
      assertWithinLimits: async () => {}, // a settlement balance has no limits of its own; the card's apply
    };
  }

  const wallet = await Wallet.findById(sourceId);
  if (!wallet || wallet.ownerType !== WALLET_OWNER_FOR_CARD[type]) throw ApiError.notFound('Wallet not found');
  if (wallet.currency !== currency) throw ApiError.badRequest(`This wallet holds ${wallet.currency}, not ${currency}`);
  let limits = wallet;
  let family = null;
  if (type === CARD_TYPE.FAMILY) {
    const member = await familyAuthz.assertFamilyMembership(wallet.familyId, holderUserId, { requirePermission: 'initiate_transaction' });
    limits = (member.limits || []).find((l) => l.currency === currency) || wallet;
    family = wallet.familyId;
  } else if (String(wallet.ownerUserId) !== String(holderUserId)) {
    throw ApiError.notFound('Wallet not found');
  }
  if (wallet.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`The wallet this card spends from is ${wallet.status}`);
  return {
    wallet,
    familyId: family,
    ledgerAccount: { accountCode: walletAccountCode(wallet.id, currency), ownerType: 'customer', ownerId: wallet.id, walletId: wallet.id },
    assertWithinLimits: (amountMinorUnits) =>
      walletLimits.assertWithinLimits({
        walletId: wallet.id,
        currency,
        dailyLimitMinor: limits.dailyLimitMinor,
        monthlyLimitMinor: limits.monthlyLimitMinor,
        amountMinorUnits,
      }),
  };
}

export async function isFamilyMaster(familyId, userId) {
  if (!familyId || !(await Family.findById(familyId))) return false;
  return familyAuthz.assertFamilyMembership(familyId, userId).then(
    (member) => member.role === FAMILY_MEMBER_ROLE.MASTER,
    () => false,
  );
}
