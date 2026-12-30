export { getLedgerPool, closeLedgerPool } from './pool.js';

export * as money from './money.js';
export * as chartOfAccounts from './chartOfAccounts.js';
export * as ledgerRepository from './ledgerRepository.js';
export * as errors from './errors.js';

export {
  postJournal,
  reverseTransaction,
  refundTransaction,
  placeHold,
  releaseHold,
  captureHold,
  getWalletBalances,
  ensureWalletBalanceRow,
  getTransactionWithEntries,
  listAccountHistory,
  sumDebitsSince,
  sumCreditsOfType,
  dailyClosingBalances,
  wasPosted,
  getAccountByCode,
  getOrCreateAccount,
  reconcileAccount,
} from './postingService.js';

/**
 * TDR-001 (PostgreSQL for the ledger, MongoDB for everything else) was
 * approved and M05's posting algorithm — chart of accounts, journal
 * entries, idempotency, holds, reversals, refunds, multi-currency,
 * BigInt-based integer minor units — is implemented in postingService.js,
 * ledgerRepository.js, chartOfAccounts.js and money.js. This is the ONLY
 * module in the codebase that may write to journal_entries or wallet
 * balance caches: every other package calls into these exports rather than
 * touching the ledger database directly.
 */
