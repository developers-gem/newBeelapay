import { wasPosted } from '@beelapay/financial-core';
import { SavingsPlan } from '../../models/savingsPlan.model.js';
import { User } from '../../models/user.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { DEFAULT_LIMITS } from '../../config/countryConfig.js';
import { logger } from '../../config/logger.js';
import { dayOf, nextDayOfMonth } from '../../utils/months.js';
import { ACCOUNT_STATUS } from '../../constants/status.js';
import { WALLET_OWNER_TYPE, WALLET_STATUS } from '../../constants/finance.js';
import { NOTIFICATION_TYPE } from '../../constants/payments.js';
import { formatMinor } from '../../utils/formatMinor.js';
import * as pinService from '../auth/pin.service.js';
import * as notificationService from '../notifications/notification.service.js';
import * as walletService from '../wallet/wallet.service.js';

/**
 * Automatic saving. The adult agrees to it once, with their PIN. On each due
 * day the money goes through the same transfer as money they add by hand, so
 * the same limits and checks apply. If it can't be done, for example because
 * there isn't enough money, that month is skipped and they are told: it
 * never creates a debt and never tries to catch up.
 */

export const serializePlan = (plan) =>
  plan?.active
    ? {
        amountMinor: plan.amountMinor,
        dayOfMonth: plan.dayOfMonth,
        sourceWalletId: String(plan.sourceWalletId),
        nextRunOn: plan.nextRunOn,
        lastRunOn: plan.lastRunOn ?? null,
        lastProblem: plan.lastProblem ?? null,
      }
    : null;

export const findPlan = (savingsWalletId) => SavingsPlan.findOne({ savingsWalletId });

const audit = (action, plan, ctx) =>
  recordAudit({
    actor: ctx.actor,
    action,
    entityType: 'Wallet',
    entityId: String(plan.savingsWalletId),
    correlationId: ctx.correlationId,
    after: { amountMinor: plan.amountMinor, dayOfMonth: plan.dayOfMonth, sourceWalletId: String(plan.sourceWalletId), active: plan.active },
  });

/** Starts or changes automatic saving. The first transfer is always on a later day, never today. */
export async function setPlan(savings, { sourceWalletId, amountMinor, dayOfMonth, pin }, ctx) {
  const source = await Wallet.findById(sourceWalletId);
  // Only the adult's own wallet: shared family money should not leave every month unnoticed.
  if (!source || source.ownerType !== WALLET_OWNER_TYPE.USER || String(source.ownerUserId) !== String(ctx.actor.sub)) throw ApiError.notFound('Wallet not found');
  if (source.currency !== savings.currency) throw ApiError.badRequest(`Choose a wallet that holds ${savings.currency}`);
  if (source.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`This wallet is ${source.status}`);
  const dailyLimitMinor = source.dailyLimitMinor ?? DEFAULT_LIMITS.defaultDailyLimitMinor[source.currency].toString();
  if (BigInt(amountMinor) > BigInt(dailyLimitMinor)) {
    throw ApiError.badRequest(`This is more than your wallet can send in a day (${formatMinor(dailyLimitMinor, source.currency)}), so it would never go through`);
  }
  await pinService.verifyPin(ctx.actor.sub, pin, ctx);

  const terms = { sourceWalletId: source.id, amountMinor, dayOfMonth, active: true, nextRunOn: nextDayOfMonth(dayOf(new Date()), dayOfMonth), lastProblem: null };
  let plan = await findPlan(savings.id);
  if (plan) {
    Object.assign(plan, terms);
    await plan.save();
  } else {
    try {
      plan = await SavingsPlan.create({ savingsWalletId: savings.id, ownerUserId: ctx.actor.sub, lastRunOn: null, ...terms });
    } catch (err) {
      if (err.code === 11000) throw ApiError.conflict('Automatic saving was just set up. Refresh to see it.');
      throw err;
    }
  }
  await audit('savings.automatic_set', plan, ctx);
}

/** No PIN: stopping must always be easy. */
export async function stopPlan(savings, ctx) {
  const plan = await findPlan(savings.id);
  if (!plan?.active) return;
  plan.active = false;
  await plan.save();
  await audit('savings.automatic_stopped', plan, ctx);
}

/** Moves the money. Returns why it couldn't, or null. Any failure that isn't about this customer is thrown, and tried again. */
async function transfer(plan, savings, key) {
  if (await wasPosted(key)) return null; // done before, but stopped before it was noted
  const user = await User.findById(plan.ownerUserId);
  if (user?.status !== ACCOUNT_STATUS.ACTIVE) return 'Your account is not active';
  try {
    await walletService.transferBetweenWallets(
      { sourceWalletId: String(plan.sourceWalletId), destinationWalletId: String(plan.savingsWalletId), amountMinor: plan.amountMinor, memo: savings.label, idempotencyKey: key },
      { actor: { sub: String(plan.ownerUserId), roles: [] }, correlationId: key, standingInstruction: true },
    );
    return null;
  } catch (err) {
    if (err.code === 'INSUFFICIENT_FUNDS') return 'There was not enough money in your wallet';
    if (err instanceof ApiError && err.statusCode < 500) return err.message;
    throw err;
  }
}

async function runPlan(plan, today) {
  const savings = await Wallet.findById(plan.savingsWalletId);
  const problem = await transfer(plan, savings, `automatic-saving-${plan.id}-${plan.nextRunOn}`);
  // Only whoever moves the date on tells the customer. If they changed the plan meanwhile, their change stands.
  const noted = await SavingsPlan.findOneAndUpdate(
    { _id: plan.id, nextRunOn: plan.nextRunOn },
    { $set: { nextRunOn: nextDayOfMonth(today, plan.dayOfMonth), lastRunOn: plan.nextRunOn, lastProblem: problem } },
  );
  if (!noted) return;
  const amount = formatMinor(plan.amountMinor, savings.currency);
  await notificationService.notify({
    userId: plan.ownerUserId,
    type: problem ? NOTIFICATION_TYPE.AUTOMATIC_SAVING_MISSED : NOTIFICATION_TYPE.AUTOMATIC_SAVING,
    title: problem ? 'Automatic saving did not go through' : 'Automatic saving',
    body: problem
      ? `${amount} was not added to ${savings.label}. ${problem.replace(/\.$/, '')}. You can add it yourself, or wait for next month.`
      : `${amount} was added to ${savings.label}.`,
  });
}

export async function runDuePlans(now = new Date()) {
  const today = dayOf(now);
  const due = await SavingsPlan.find({ active: true, nextRunOn: { $lte: today } });
  for (const plan of due) {
    // One plan's trouble must not stop the others. It stays due and is tried again on the next run.
    await runPlan(plan, today).catch((err) => logger.error({ err, planId: plan.id }, 'Automatic saving failed'));
  }
  return due.length;
}
