/**
 * Country Configuration Engine (minimal, MVP form) — per
 * documentation/02_MVP_Functional_Specification.md Section 4 ("exact
 * currency list is a country-configuration value, not hardcoded") and the
 * brief's instruction: "For South Sudan MVP, activate only currencies and
 * wallet operations authorised by the agreed product and regulatory
 * configuration."
 *
 * This is a static config object for the single-market MVP, not a
 * database-backed multi-tenant engine — that is an explicitly out-of-scope
 * future extension (see documentation). What matters for this phase is
 * that currency/operation activation is checked through this one module
 * rather than hardcoded inline at each call site, so widening it later
 * (new country, new currency) is a config change, not a code change
 * scattered across services.
 */

import { SUPPORTED_CURRENCIES } from '@beelapay/financial-core/src/money.js';
import { ApiError } from '../utils/ApiError.js';

export const COUNTRY_CODE = 'SS'; // South Sudan

/**
 * Per the functional spec: "MVP launches with SSP (South Sudanese Pound) as
 * primary and USD as a secondary configured currency." All nine currencies
 * from the brief's "Initial currency model" are modeled in the ledger
 * (money.js) so the schema and chart of accounts are ready for expansion,
 * but only these two are activated for real wallet operations in this MVP
 * configuration.
 */
export const ACTIVE_CURRENCIES = Object.freeze(['SSP', 'USD']);

export const PRIMARY_CURRENCY = 'SSP';

/** Wallet operations authorised for the South Sudan MVP configuration. */
export const ACTIVE_WALLET_OPERATIONS = Object.freeze([
  'create',
  'activate',
  'freeze',
  'unfreeze',
  'transfer_internal', // BeelaPay-to-BeelaPay
  'fx_conversion', // between the two active currencies only
]);

/** Default configurable limits (overridable per wallet/family member — these are the product defaults, not hard caps in code). */
export const DEFAULT_LIMITS = Object.freeze({
  maxAttachedAccountsPerFamily: 5,
  defaultDailyLimitMinor: { SSP: 50_000_00n, USD: 200_00n },
  defaultMonthlyLimitMinor: { SSP: 500_000_00n, USD: 2_000_00n },
});

export function isCurrencyModeled(currency) {
  return SUPPORTED_CURRENCIES.includes(currency);
}

export function isCurrencyActive(currency) {
  return ACTIVE_CURRENCIES.includes(currency);
}

export function assertCurrencyActive(currency) {
  if (!isCurrencyActive(currency)) {
    throw ApiError.badRequest(
      `Currency "${currency}" is not activated for the South Sudan MVP configuration (active: ${ACTIVE_CURRENCIES.join(', ')})`,
      { code: 'CURRENCY_NOT_ACTIVE' },
    );
  }
}

export function isWalletOperationActive(operation) {
  return ACTIVE_WALLET_OPERATIONS.includes(operation);
}

export default {
  COUNTRY_CODE,
  ACTIVE_CURRENCIES,
  PRIMARY_CURRENCY,
  ACTIVE_WALLET_OPERATIONS,
  DEFAULT_LIMITS,
  isCurrencyModeled,
  isCurrencyActive,
  assertCurrencyActive,
  isWalletOperationActive,
};
