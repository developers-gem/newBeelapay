import { postJournal, getAccountByCode, dailyClosingBalances, sumCreditsOfType } from '@beelapay/financial-core';
import { walletAccountCode, savingsInterestExpenseAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Wallet } from '../../models/wallet.model.js';
import { logger } from '../../config/logger.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';
import { NOTIFICATION_TYPE } from '../../constants/payments.js';
import { monthOf, monthStart, monthName, nextMonth, previousMonth } from '../../utils/months.js';
import { formatMinor } from '../../utils/formatMinor.js';
import { getSavingsInterestBps } from '../settings/settings.service.js';
import * as notificationService from '../notifications/notification.service.js';

/**
 * Interest on a child's savings: worked out on what was there at the end of
 * each day, and paid in once a month, early on the 1st for the month before.
 */

/** Whole minor units, rounded down once for the month rather than every day. */
export function interestFor(dailyBalances, yearlyRateBps, daysInYear) {
  const total = dailyBalances.reduce((sum, balance) => sum + (balance > 0n ? balance : 0n), 0n);
  return (total * BigInt(yearlyRateBps)) / (10_000n * BigInt(daysInYear));
}

const daysInYear = (month) => {
  const year = monthStart(month).getUTCFullYear();
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
};

export async function totalInterestMinor(wallet) {
  const account = await getAccountByCode(walletAccountCode(wallet.id, wallet.currency));
  return account ? sumCreditsOfType(account.id, 'interest') : 0n;
}

async function payMonth(wallet, month) {
  const { currency } = wallet;
  const account = await getAccountByCode(walletAccountCode(wallet.id, currency));
  const [rates, balances] = await Promise.all([
    getSavingsInterestBps(month),
    account ? dailyClosingBalances(account.id, monthStart(month), monthStart(nextMonth(month))) : [],
  ]);
  const amountMinorUnits = interestFor(balances, rates[currency], daysInYear(month));
  if (amountMinorUnits > 0n) {
    const key = `savings-interest-${wallet.id}-${month}`; // a month can only ever be paid once
    await postJournal({
      type: 'interest',
      idempotencyKey: key,
      correlationId: key,
      metadata: { memo: `Interest for ${monthName(month)}`, month, yearlyRateBps: rates[currency] },
      legs: [
        { accountCode: savingsInterestExpenseAccountCode(currency), currency, ownerType: 'internal', direction: 'debit', amountMinorUnits },
        { accountCode: walletAccountCode(wallet.id, currency), currency, ownerType: 'customer', ownerId: wallet.id, walletId: wallet.id, direction: 'credit', amountMinorUnits },
      ],
    });
  }
  // Only whoever moves the month on tells the customer.
  const noted = await Wallet.findOneAndUpdate({ _id: wallet.id, interestPaidThrough: wallet.interestPaidThrough ?? null }, { $set: { interestPaidThrough: month } });
  if (noted && amountMinorUnits > 0n) {
    await notificationService.notify({
      userId: wallet.ownerUserId,
      type: NOTIFICATION_TYPE.SAVINGS_INTEREST,
      title: 'Interest added',
      body: `${wallet.label} earned ${formatMinor(amountMinorUnits, currency)} in interest for ${monthName(month)}.`,
    });
  }
  wallet.interestPaidThrough = month;
}

export async function payDueInterest(now = new Date()) {
  // An hour into the 1st, so a transfer that started just before midnight has finished.
  const lastMonth = previousMonth(monthOf(new Date(now.getTime() - 3_600_000)));
  const wallets = await Wallet.find({ ownerType: WALLET_OWNER_TYPE.SAVINGS, status: { $ne: WALLET_STATUS.CLOSED }, interestPaidThrough: { $ne: lastMonth } });
  for (const wallet of wallets) {
    try {
      const paidThrough = wallet.interestPaidThrough || previousMonth(monthOf(wallet.createdAt));
      for (let month = nextMonth(paidThrough); month <= lastMonth; month = nextMonth(month)) await payMonth(wallet, month);
    } catch (err) {
      logger.error({ err, walletId: wallet.id }, 'Savings interest failed'); // stays due, so the next run tries again
    }
  }
}
