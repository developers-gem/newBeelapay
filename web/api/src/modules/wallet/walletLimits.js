import { sumDebitsSince, getAccountByCode } from '@beelapay/financial-core';
import { walletAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { DEFAULT_LIMITS } from '../../config/countryConfig.js';
import { ApiError } from '../../utils/ApiError.js';

function startOfUtcDay(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function startOfUtcMonth(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function resolveConfiguredLimit(configuredMinor, defaultsByCurrency, currency) {
  if (configuredMinor !== null && configuredMinor !== undefined) return BigInt(configuredMinor);
  const fallback = defaultsByCurrency[currency];
  return fallback === undefined ? null : BigInt(fallback);
}

/**
 * Enforces a wallet's (or, for shared-wallet spending, a family member's)
 * configured daily/monthly limit against what has actually posted so far
 * in the current UTC day/month, by summing real ledger debits — not a
 * separately-maintained running counter that could drift from the ledger.
 * A null limit (no daily/monthly cap configured) is unlimited.
 */
export async function assertWithinLimits({ walletId, currency, dailyLimitMinor, monthlyLimitMinor, amountMinorUnits }) {
  const account = await getAccountByCode(walletAccountCode(walletId, currency));
  if (!account) return; // brand-new wallet with no ledger account yet — nothing posted, trivially within limits

  const daily = resolveConfiguredLimit(dailyLimitMinor, DEFAULT_LIMITS.defaultDailyLimitMinor, currency);
  const monthly = resolveConfiguredLimit(monthlyLimitMinor, DEFAULT_LIMITS.defaultMonthlyLimitMinor, currency);

  if (daily !== null) {
    const usedToday = await sumDebitsSince(account.id, startOfUtcDay());
    if (usedToday + amountMinorUnits > daily) {
      throw ApiError.conflict(`Daily spending limit exceeded for this wallet (${currency})`, {
        code: 'DAILY_LIMIT_EXCEEDED',
        limitMinor: daily.toString(),
        usedMinor: usedToday.toString(),
      });
    }
  }

  if (monthly !== null) {
    const usedThisMonth = await sumDebitsSince(account.id, startOfUtcMonth());
    if (usedThisMonth + amountMinorUnits > monthly) {
      throw ApiError.conflict(`Monthly spending limit exceeded for this wallet (${currency})`, {
        code: 'MONTHLY_LIMIT_EXCEEDED',
        limitMinor: monthly.toString(),
        usedMinor: usedThisMonth.toString(),
      });
    }
  }
}

export default { assertWithinLimits };
