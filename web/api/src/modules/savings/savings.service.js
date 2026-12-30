import { getWalletBalances } from '@beelapay/financial-core';
import { Wallet } from '../../models/wallet.model.js';
import { Card } from '../../models/card.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';
import { monthOf } from '../../utils/months.js';
import { getSavingsInterestBps } from '../settings/settings.service.js';
import { findPlan, serializePlan, setPlan, stopPlan } from './savingsPlan.service.js';
import { totalInterestMinor } from './savingsInterest.service.js';
import * as walletService from '../wallet/wallet.service.js';

/**
 * Savings for a child's future, which the Anaya Card is for. Each one is a
 * wallet of its own, opened and controlled by an adult. Money can be added
 * from any wallet, and taken out only to the adult's own wallet (enforced in
 * wallet.service.js) or with an Anaya Card, within the allowance they set.
 *
 * Savings earn interest (savingsInterest.service.js) and can grow by
 * themselves every month (savingsPlan.service.js).
 *
 * Only the child's first name or nickname is asked for: nothing else about
 * a child is needed.
 */

const MAX_SAVINGS = 10;

async function serializeSavings(wallet) {
  const [balances, card, plan, rates, interestMinor] = await Promise.all([
    getWalletBalances(wallet.id),
    Card.findOne({ sourceId: wallet.id, open: true }),
    findPlan(wallet.id),
    getSavingsInterestBps(monthOf(new Date())),
    totalInterestMinor(wallet),
  ]);
  return {
    id: wallet.id,
    childName: wallet.savings.childName,
    goalName: wallet.savings.goalName,
    targetMinor: wallet.savings.targetMinor,
    targetDate: wallet.savings.targetDate,
    currency: wallet.currency,
    status: wallet.status,
    savedMinor: (balances?.availableMinorUnits ?? 0n).toString(),
    interestMinor: interestMinor.toString(), // earned so far, already part of savedMinor
    interestBps: rates[wallet.currency], // a year, in hundredths of a percent
    automatic: serializePlan(plan),
    cardId: card?.id || null,
    createdAt: wallet.createdAt,
  };
}

async function loadOwn(id, actor) {
  const wallet = await Wallet.findById(id);
  if (!wallet || wallet.ownerType !== WALLET_OWNER_TYPE.SAVINGS || String(wallet.ownerUserId) !== String(actor.sub)) {
    throw ApiError.notFound('Anaya not found');
  }
  return wallet;
}

export async function listSavings(actor) {
  const wallets = await Wallet.find({ ownerUserId: actor.sub, ownerType: WALLET_OWNER_TYPE.SAVINGS }).sort({ createdAt: 1 });
  return Promise.all(wallets.map(serializeSavings));
}

export async function createSavings({ childName, goalName, currency, targetMinor = null, targetDate = null }, ctx) {
  if ((await Wallet.countDocuments({ ownerUserId: ctx.actor.sub, ownerType: WALLET_OWNER_TYPE.SAVINGS })) >= MAX_SAVINGS) {
    throw ApiError.conflict(`You can have up to ${MAX_SAVINGS} savings goals`);
  }
  const wallet = await walletService.createSavingsWallet(
    { userId: ctx.actor.sub, currency, savings: { childName, goalName, targetMinor, targetDate } },
    ctx,
  );
  return serializeSavings(wallet);
}

export async function updateSavings(id, changes, ctx) {
  const wallet = await loadOwn(id, ctx.actor);
  const { childName, goalName, targetMinor, targetDate } = wallet.savings;
  const before = { childName, goalName, targetMinor, targetDate };
  wallet.savings = { ...before, ...changes };
  wallet.label = `${wallet.savings.childName} – ${wallet.savings.goalName}`;
  await wallet.save();
  await recordAudit({
    actor: ctx.actor,
    action: 'savings.updated',
    entityType: 'Wallet',
    entityId: wallet.id,
    correlationId: ctx.correlationId,
    before,
    after: changes,
  });
  return serializeSavings(wallet);
}

export async function addMoney(id, { sourceWalletId, amountMinor, pin, idempotencyKey }, ctx) {
  const wallet = await loadOwn(id, ctx.actor);
  await walletService.transferBetweenWallets(
    { sourceWalletId, destinationWalletId: wallet.id, amountMinor, memo: wallet.label, pin, idempotencyKey },
    ctx,
  );
  return serializeSavings(wallet);
}

export async function setAutomaticSaving(id, terms, ctx) {
  const wallet = await loadOwn(id, ctx.actor);
  await setPlan(wallet, terms, ctx);
  return serializeSavings(wallet);
}

export async function stopAutomaticSaving(id, ctx) {
  const wallet = await loadOwn(id, ctx.actor);
  await stopPlan(wallet, ctx);
  return serializeSavings(wallet);
}

export async function takeOutMoney(id, { amountMinor, pin, idempotencyKey }, ctx) {
  const wallet = await loadOwn(id, ctx.actor);
  const own = await Wallet.findOne({ ownerUserId: ctx.actor.sub, ownerType: WALLET_OWNER_TYPE.USER, currency: wallet.currency, status: WALLET_STATUS.ACTIVE });
  if (!own) throw ApiError.conflict(`You need an active ${wallet.currency} wallet to move this money to`);
  await walletService.transferBetweenWallets(
    { sourceWalletId: wallet.id, destinationWalletId: own.id, amountMinor, memo: wallet.label, pin, idempotencyKey },
    ctx,
  );
  return serializeSavings(wallet);
}
