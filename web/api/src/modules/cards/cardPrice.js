import { postJournal, wasPosted, errors as ledgerErrors } from '@beelapay/financial-core';
import { walletAccountCode, feeRevenueAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { CARD_TYPE, CARD_PRODUCTS } from '../../constants/cards.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';

/**
 * Who pays for a card. A business card is paid from the business balance.
 * Every other card is paid from the holder's own wallet, never from a
 * child's savings or the family's shared money.
 */
export async function findPriceSource({ type, currency, holderUserId }, funding) {
  if (type === CARD_TYPE.ENTREPRENEURS) return funding.ledgerAccount;
  const own = await Wallet.findOne({ ownerUserId: holderUserId, ownerType: WALLET_OWNER_TYPE.USER, currency, status: WALLET_STATUS.ACTIVE });
  if (!own) throw ApiError.conflict(`You need an active ${currency} wallet of your own to pay for this card`, { code: 'NO_WALLET_FOR_CARD_PRICE' });
  return { accountCode: walletAccountCode(own.id, currency), ownerType: 'customer', ownerId: own.id, walletId: own.id };
}

const keyFor = (card) => `card-price-${card.id}`;

/** Takes the price of a card, once however often it is called. Throws an ApiError if there isn't enough money. */
export async function chargeCardPrice(card, source, ctx) {
  const amountMinorUnits = BigInt(card.priceMinor || '0');
  if (amountMinorUnits === 0n) return;
  const { currency } = card;
  const { name } = CARD_PRODUCTS.find((p) => p.type === card.type);
  try {
    await postJournal({
      type: 'fee',
      idempotencyKey: keyFor(card),
      correlationId: ctx.correlationId || keyFor(card),
      initiatedBy: String(card.holderUserId),
      metadata: { memo: `${name} ending ${card.last4}`, cardId: String(card.id) },
      legs: [
        { ...source, currency, direction: 'debit', amountMinorUnits, requireSufficientFunds: true },
        { accountCode: feeRevenueAccountCode('card', currency), currency, ownerType: 'internal', direction: 'credit', amountMinorUnits },
      ],
    });
  } catch (err) {
    if (err instanceof ledgerErrors.InsufficientFundsError) throw ApiError.conflict('There is not enough money to pay for this card', { code: 'NOT_ENOUGH_FOR_CARD_PRICE' });
    throw err;
  }
}

export const isPaidFor = async (card) => BigInt(card.priceMinor || '0') === 0n || wasPosted(keyFor(card));
