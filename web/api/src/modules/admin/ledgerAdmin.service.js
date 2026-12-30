import {
  getAccountByCode,
  listAccountHistory,
  getTransactionWithEntries,
  getWalletBalances,
  reconcileAccount,
  reverseTransaction,
} from '@beelapay/financial-core';
import { walletAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { fromMinorUnits } from '@beelapay/financial-core/src/money.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import * as walletService from '../wallet/wallet.service.js';

/**
 * Read-only financial account + ledger inspection, and the few controlled
 * financial operations (reversal, wallet freeze override) the brief asks
 * for admin screens to expose — restricted to FINANCE_OPERATOR_ROLES at
 * the route layer. This module never bypasses postingService.postJournal
 * for a write; "controlled" means it only ever calls the same
 * non-negotiable posting/reversal entry points everything else uses.
 */

export async function inspectWallet(walletId) {
  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw ApiError.notFound('Wallet not found');
  const raw = await getWalletBalances(walletId);
  const balances = raw && {
    walletId,
    currency: raw.currency,
    ledgerMinor: raw.ledgerMinorUnits.toString(),
    availableMinor: raw.availableMinorUnits.toString(),
    heldMinor: raw.heldMinorUnits.toString(),
    pendingMinor: raw.pendingMinorUnits.toString(),
  };
  return { wallet: walletService.serializeWallet(wallet), balances };
}

export async function inspectAccountByCode(code) {
  const account = await getAccountByCode(code);
  if (!account) throw ApiError.notFound('Ledger account not found');
  return account;
}

export async function getAccountHistory(code, { limit, before }) {
  const account = await getAccountByCode(code);
  if (!account) throw ApiError.notFound('Ledger account not found');
  const rows = await listAccountHistory(account.id, { limit, before });
  return rows.map((row) => ({
    id: row.id,
    transactionId: row.transaction_id,
    direction: row.direction,
    amountMinor: row.amount_minor_units,
    amount: fromMinorUnits(row.amount_minor_units, row.currency),
    currency: row.currency,
    transactionType: row.transaction_type,
    transactionState: row.transaction_state,
    correlationId: row.correlation_id,
    createdAt: row.created_at,
  }));
}

export async function getTransaction(transactionId) {
  const result = await getTransactionWithEntries(transactionId);
  if (!result) throw ApiError.notFound('Transaction not found');
  return result;
}

export async function reconcileWallet(walletId) {
  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw ApiError.notFound('Wallet not found');
  const account = await getAccountByCode(walletAccountCode(walletId, wallet.currency));
  if (!account) throw ApiError.notFound('Ledger account not found for this wallet');
  const report = await reconcileAccount(account.id, { walletId });
  return {
    ...report,
    recomputedLedgerMinorUnits: report.recomputedLedgerMinorUnits.toString(),
    cachedLedgerMinorUnits: report.cachedLedgerMinorUnits === null ? null : report.cachedLedgerMinorUnits.toString(),
  };
}

export async function adminReverseTransaction({ transactionId, reason }, ctx) {
  const idempotencyKey = `admin-reversal-${transactionId}-${ctx.actor.sub}`;
  const result = await reverseTransaction({
    transactionId,
    idempotencyKey,
    correlationId: ctx.correlationId,
    reason,
    initiatedBy: String(ctx.actor.sub),
  });
  await recordAudit({
    actor: ctx.actor,
    action: 'admin.ledger.transaction_reversed',
    entityType: 'Transaction',
    entityId: transactionId,
    correlationId: ctx.correlationId,
    after: { reversalTransactionId: result.transaction.id, reason },
    ipAddress: ctx.ipAddress,
  });
  return result;
}

export async function adminFreezeWallet(walletId, { reason }, ctx) {
  // skipOwnershipCheck: this call is only reachable after requireRole(...FINANCE_OPERATOR_ROLES)
  // at the route layer and the maker-checker approval-decision check in
  // approval.service.js — ctx.actor is a verified admin, never the wallet's
  // owner, so the customer-facing ownership/family-membership check in
  // walletService.freezeWallet() does not apply here. See that function's
  // header comment for the full explanation.
  const result = await walletService.freezeWallet(walletId, { reason }, ctx, { skipOwnershipCheck: true });
  await recordAudit({
    actor: ctx.actor,
    action: 'admin.wallet.frozen',
    entityType: 'Wallet',
    entityId: walletId,
    correlationId: ctx.correlationId,
    after: { reason },
    ipAddress: ctx.ipAddress,
  });
  return result;
}

/**
 * The admin-initiated counterpart to adminFreezeWallet (M10 brief:
 * "Freeze/unfreeze accounts with authorization"). `walletService.unfreezeWallet`
 * already existed (used by the customer's own self-service unfreeze route)
 * but had no admin entry point until this phase — both directions now go
 * through the same maker-checker gate (see approval.service.js) since
 * either one is a "sensitive financial operation" an admin could otherwise
 * apply unilaterally to a customer's funds access.
 */
export async function adminUnfreezeWallet(walletId, _payload, ctx) {
  // skipOwnershipCheck: see adminFreezeWallet() above — same reasoning.
  const result = await walletService.unfreezeWallet(walletId, ctx, { skipOwnershipCheck: true });
  await recordAudit({
    actor: ctx.actor,
    action: 'admin.wallet.unfrozen',
    entityType: 'Wallet',
    entityId: walletId,
    correlationId: ctx.correlationId,
    after: {},
    ipAddress: ctx.ipAddress,
  });
  return result;
}

export default {
  inspectWallet,
  inspectAccountByCode,
  getAccountHistory,
  getTransaction,
  reconcileWallet,
  adminReverseTransaction,
  adminFreezeWallet,
  adminUnfreezeWallet,
};
