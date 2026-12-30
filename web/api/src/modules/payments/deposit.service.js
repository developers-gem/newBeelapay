import { postJournal } from '@beelapay/financial-core';
import { walletAccountCode, suspenseBankFundingAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Payment } from '../../models/payment.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { User } from '../../models/user.model.js';
import { ProviderConfig } from '../../models/providerConfig.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import { PAYMENT_TYPE, PAYMENT_STATUS, EXTERNAL_PAYMENT_RAILS, PROVIDER_SIMULATION_MODE } from '../../constants/payments.js';
import { WALLET_STATUS } from '../../constants/finance.js';
import * as notificationService from '../notifications/notification.service.js';
import { sendTransactionCreditSms } from '../../services/sms/smsNotificationService.js';
import { getBalances } from '../wallet/wallet.service.js';
import crypto from 'node:crypto';

/**
 * "Add/fund money" (mobile brief item 11) — a wallet cash-in via a bank or
 * mobile-money rail. The inbound counterpart to M07's existing
 * EXTERNAL_PAYOUT (cash-out) path, which this deliberately does NOT reuse:
 * EXTERNAL_PAYOUT's hold/provider-callback/dead-letter machinery exists to
 * make an *outbound* payout safely retryable and reversible while a real
 * rail processes it asynchronously. A cash-in has the opposite risk
 * profile — there is no customer money at risk of being double-spent while
 * waiting on a callback, since nothing is debited from the customer until
 * the provider has already confirmed receipt of their funds in reality.
 * This sandbox models that as a synchronous confirm: a single
 * `ProviderConfig`-driven success/failure decision made at request time,
 * rather than a webhook-driven two-phase flow. A later phase adding a real
 * provider integration would most likely make this asynchronous too (the
 * provider confirms via a webhook once the customer actually completes the
 * bank/mobile-money deposit) — documented here as a known simplification,
 * not an oversight.
 *
 * Still a single source of truth: every "payment" (inbound or outbound)
 * lives in the same `Payment` collection and goes through the same
 * `GET /payments`, `GET /payments/:id`, `GET /payments/:id/receipt`
 * endpoints — a deposit is a Payment like any other, distinguished only by
 * `type: 'wallet_deposit'`. Because the schema's `sourceWalletId` is
 * required (every payment debits *something*) and a deposit has no
 * customer-owned source wallet, `sourceWalletId` is set equal to
 * `destinationWalletId` by convention for this type — the real source is
 * external and is recorded via `rail`/`providerRef` instead.
 */

const DEPOSIT_MIN_MINOR = Object.freeze({ SSP: 100n, USD: 100n }); // 1.00 in either currency — a sandbox floor against zero/near-zero noise
const DEPOSIT_MAX_MINOR = Object.freeze({ SSP: 500_000_00n, USD: 10_000_00n }); // 500,000 SSP / 10,000 USD per request — a documented sandbox cap, not a brief-specified limit

function generateReceiptNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `BPY-${datePart}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function serializeDeposit(payment) {
  return {
    id: payment.id,
    type: payment.type,
    rail: payment.rail,
    status: payment.status,
    destinationWalletId: String(payment.destinationWalletId),
    currency: payment.currency,
    amountMinor: payment.amountMinor,
    feeMinor: payment.feeMinor,
    receiptNumber: payment.receiptNumber,
    providerRef: payment.providerRef,
    ledgerTransactionId: payment.ledgerTransactionId,
    failureReason: payment.failureReason,
    history: payment.history.map((h) => ({ status: h.status, changedAt: h.changedAt, note: h.note })),
    correlationId: payment.correlationId,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

export async function initiateDeposit({ walletId, amountMinor, rail, idempotencyKey }, ctx) {
  if (!idempotencyKey) throw ApiError.badRequest('An Idempotency-Key header is required for money-moving requests');
  if (!EXTERNAL_PAYMENT_RAILS.includes(rail)) throw ApiError.badRequest(`Unsupported funding rail "${rail}"`);

  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw ApiError.notFound('Wallet not found');
  if (String(wallet.ownerUserId) !== String(ctx.actor.sub)) {
    throw ApiError.forbidden('You do not have access to this wallet');
  }
  if (wallet.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`Wallet is ${wallet.status}, not active`);
  assertCurrencyActive(wallet.currency);

  const amount = BigInt(amountMinor);
  if (amount <= 0n) throw ApiError.badRequest('amountMinor must be positive');
  const min = DEPOSIT_MIN_MINOR[wallet.currency] ?? 100n;
  const max = DEPOSIT_MAX_MINOR[wallet.currency] ?? 100_000_00n;
  if (amount < min || amount > max) {
    throw ApiError.badRequest(`Amount must be between ${min} and ${max} minor units of ${wallet.currency} per deposit`);
  }

  // Fast-path idempotency (postJournal's own idempotency key below is the
  // non-bypassable guard; this short-circuits an exact retry before it
  // re-runs provider-config/compliance logic at all).
  const existing = await Payment.findOne({ idempotencyKey, initiatedByUserId: ctx.actor.sub, type: PAYMENT_TYPE.WALLET_DEPOSIT });
  if (existing) return serializeDeposit(existing);

  const payment = await Payment.create({
    initiatedByUserId: ctx.actor.sub,
    type: PAYMENT_TYPE.WALLET_DEPOSIT,
    rail,
    sourceWalletId: wallet.id, // see module doc comment — no customer source wallet for a deposit
    destinationWalletId: wallet.id,
    beneficiaryId: null,
    merchantId: null,
    merchantPaymentRequestId: null,
    currency: wallet.currency,
    amountMinor: amount.toString(),
    feeMinor: '0',
    memo: null,
    status: PAYMENT_STATUS.PROCESSING,
    history: [{ status: PAYMENT_STATUS.PROCESSING, changedAt: new Date(), changedBy: null, note: `Deposit requested via ${rail}` }],
    idempotencyKey,
    correlationId: ctx.correlationId,
    providerRef: null,
    providerAttempts: [],
    holdId: null,
    ledgerTransactionId: null,
    failureReason: null,
  });

  let config = await ProviderConfig.findOne({ provider: rail });
  if (!config) config = await ProviderConfig.create({ provider: rail, mode: PROVIDER_SIMULATION_MODE.SUCCESS, delayMs: 300 });

  if (config.mode === PROVIDER_SIMULATION_MODE.FAILURE || config.mode === PROVIDER_SIMULATION_MODE.OUTAGE) {
    payment.status = PAYMENT_STATUS.FAILED;
    payment.failureReason =
      config.mode === PROVIDER_SIMULATION_MODE.OUTAGE
        ? `${rail} is currently unavailable (simulated outage mode)`
        : `${rail} declined the deposit (simulated failure mode)`;
    payment.history.push({ status: PAYMENT_STATUS.FAILED, changedAt: new Date(), changedBy: null, note: payment.failureReason });
    await payment.save();
    await recordAudit({
      actor: ctx.actor,
      action: 'payment.deposit.failed',
      entityType: 'Payment',
      entityId: payment.id,
      correlationId: ctx.correlationId,
      after: { walletId: wallet.id, amountMinor: payment.amountMinor, currency: wallet.currency, rail, reason: payment.failureReason },
    });
    return serializeDeposit(payment);
  }

  const providerRef = `${rail}-${crypto.randomUUID()}`;
  const result = await postJournal({
    type: 'transfer',
    idempotencyKey: `deposit-${payment.id}`,
    correlationId: ctx.correlationId,
    initiatedBy: String(ctx.actor.sub),
    metadata: { paymentId: String(payment.id), rail, providerRef },
    legs: [
      {
        accountCode: suspenseBankFundingAccountCode(wallet.currency),
        currency: wallet.currency,
        ownerType: 'internal',
        direction: 'debit',
        amountMinorUnits: amount,
      },
      {
        accountCode: walletAccountCode(wallet.id, wallet.currency),
        currency: wallet.currency,
        ownerType: 'customer',
        ownerId: wallet.id,
        direction: 'credit',
        amountMinorUnits: amount,
        walletId: wallet.id,
      },
    ],
  });

  payment.providerRef = providerRef;
  payment.ledgerTransactionId = result.transaction.id;
  payment.receiptNumber = generateReceiptNumber();
  payment.status = PAYMENT_STATUS.SETTLED;
  payment.history.push(
    { status: PAYMENT_STATUS.POSTED, changedAt: new Date(), changedBy: null, note: 'Ledger posting confirmed' },
    { status: PAYMENT_STATUS.SETTLED, changedAt: new Date(), changedBy: null, note: `Deposit settled via ${rail}` },
  );
  await payment.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'payment.deposit.settled',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: { walletId: wallet.id, amountMinor: payment.amountMinor, currency: wallet.currency, rail, receiptNumber: payment.receiptNumber },
  });

  // Best-effort notification fan-out — never allowed to fail a settlement
  // that has already posted (same contract as payment.service.js's own
  // settlePayment SMS fan-out).
  try {
    const [user, balances] = await Promise.all([User.findById(ctx.actor.sub), getBalances(wallet.id, ctx.actor)]);
    await Promise.all([
      sendTransactionCreditSms({
        userId: ctx.actor.sub,
        to: user?.phone,
        amountMinor: payment.amountMinor,
        currency: wallet.currency,
        balanceMinor: balances?.availableMinor,
        correlationId: ctx.correlationId,
      }),
      notificationService.notify({
        userId: ctx.actor.sub,
        type: 'payment_settled',
        title: 'Deposit received',
        body: `${payment.amountMinor} ${wallet.currency} (minor units) added to your wallet via ${rail}.`,
        paymentId: payment.id,
      }),
    ]);
  } catch {
    // Notification/SMS failures never roll back a settled deposit.
  }

  return serializeDeposit(payment);
}
