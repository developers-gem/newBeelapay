/**
 * Canonical chart-of-accounts codes and the account "type" (for the
 * ledger_accounts.type CHECK constraint: asset/liability/revenue/expense/
 * equity) each code family uses. Mirrors
 * documentation/04_Financial_Ledger_Design.md Section 2-4 exactly — this is
 * the one place account-naming conventions are decided, so every service
 * that posts to the ledger uses the same codes.
 */

export function walletAccountCode(ownerId, currency) {
  return `WALLET:${ownerId}:${currency}`;
}

export function merchantSettlementAccountCode(merchantId, currency) {
  return `MERCHANT_SETTLEMENT:${merchantId}:${currency}`;
}

export function suspenseFxConversionAccountCode(currency) {
  return `SUSPENSE:FX_CONVERSION:${currency}`;
}

export function suspenseBankFundingAccountCode(currency) {
  return `SUSPENSE:BANK_FUNDING:${currency}`;
}

export function suspenseBankPayoutAccountCode(currency) {
  return `SUSPENSE:BANK_PAYOUT:${currency}`;
}

export function suspenseMobileMoneyPayoutAccountCode(currency) {
  return `SUSPENSE:MOBILE_MONEY_PAYOUT:${currency}`;
}

/** What is owed to a bank or mobile-money provider for its own charges, collected from customers on its behalf. */
export function providerChargeAccountCode(rail, currency) {
  return `CLEARING:PROVIDER_CHARGE:${rail}:${currency}`;
}

/** What is owed to the card issuer for purchases customers have made. */
export function suspenseCardSettlementAccountCode(currency) {
  return `SUSPENSE:CARD_SETTLEMENT:${currency}`;
}

export function feeRevenueAccountCode(feeType, currency) {
  return `REVENUE:FEES:${feeType}:${currency}`;
}

/** What Beelapay pays out as interest on savings. */
export function savingsInterestExpenseAccountCode(currency) {
  return `EXPENSE:SAVINGS_INTEREST:${currency}`;
}

export function fxSpreadClearingAccountCode(currency) {
  return `CLEARING:FX_SPREAD:${currency}`;
}

export function merchantFeeClearingAccountCode(currency) {
  return `CLEARING:MERCHANT_FEE:${currency}`;
}

export function fxGainAccountCode(currency) {
  return `FX:GAIN:${currency}`;
}

export function fxLossAccountCode(currency) {
  return `FX:LOSS:${currency}`;
}

/**
 * Every internal (non-customer) account code this module knows how to
 * create on demand, with its ledger_accounts.type. Customer/merchant wallet
 * accounts are NOT in this table — they are created explicitly, one per
 * wallet, with owner_type/owner_id set (see ledgerRepository.getOrCreateAccount).
 */
export function accountTypeForCode(code) {
  if (code.startsWith('WALLET:')) return 'liability';
  if (code.startsWith('MERCHANT_SETTLEMENT:')) return 'liability';
  if (code.startsWith('SUSPENSE:')) return 'asset';
  if (code.startsWith('REVENUE:')) return 'revenue';
  if (code.startsWith('EXPENSE:')) return 'expense';
  if (code.startsWith('CLEARING:')) return 'liability';
  if (code.startsWith('FX:GAIN:')) return 'revenue';
  if (code.startsWith('FX:LOSS:')) return 'expense';
  throw new Error(`No known account type for code "${code}" — pass type explicitly`);
}

export default {
  walletAccountCode,
  merchantSettlementAccountCode,
  suspenseFxConversionAccountCode,
  suspenseBankFundingAccountCode,
  suspenseBankPayoutAccountCode,
  suspenseMobileMoneyPayoutAccountCode,
  providerChargeAccountCode,
  suspenseCardSettlementAccountCode,
  feeRevenueAccountCode,
  savingsInterestExpenseAccountCode,
  fxSpreadClearingAccountCode,
  merchantFeeClearingAccountCode,
  fxGainAccountCode,
  fxLossAccountCode,
  accountTypeForCode,
};
