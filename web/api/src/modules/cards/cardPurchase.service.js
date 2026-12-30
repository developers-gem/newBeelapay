import crypto from 'node:crypto';
import { postJournal, refundTransaction, errors as ledgerErrors } from '@beelapay/financial-core';
import { suspenseCardSettlementAccountCode, feeRevenueAccountCode } from '@beelapay/financial-core/src/chartOfAccounts.js';
import { cardEventSchema } from '@beelapay/api-contracts/schemas';
import { Card } from '../../models/card.model.js';
import { Payment } from '../../models/payment.model.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { CARD_STATUS } from '../../constants/cards.js';
import { PAYMENT_TYPE, PAYMENT_RAIL, PAYMENT_STATUS, NOTIFICATION_TYPE, COMPLIANCE_SCREENING_STATUS } from '../../constants/payments.js';
import { cardIssuer } from '../../services/cardIssuer/index.js';
import * as notificationService from '../notifications/notification.service.js';
import { totalDebitMinor, oneTimeFeeLegs, settlePayment, failPayment, applyTransition } from '../payments/payment.service.js';
import { quoteOneTimeFee, claimOneTimeFee } from '../payments/oneTimeFee.js';
import { screenPayment } from '../payments/complianceScreening.js';
import { resolveFunding } from './cardFunding.js';

/**
 * What happens when a card is used. The issuer sends a signed message and
 * waits for the answer: approve or decline. An approved purchase is posted to
 * the ledger before the answer goes back, and every purchase on a known card,
 * declined ones included, is kept as a payment so the customer can see it.
 */

const approved = { decision: 'approved' };
const declined = (reason) => ({ decision: 'declined', reason });
const ctx = {}; // no person did this: the audit log and payment history record it under the holder or as the system

function startOfUtc(unit) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), unit === 'day' ? now.getUTCDate() : 1));
}

/** Refunded purchases still count, so a refund can't be used to spend past the limit. */
async function spentOnCard(cardId, since) {
  const payments = await Payment.find({ cardId, status: { $in: [PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.SETTLED, PAYMENT_STATUS.REFUNDED] }, createdAt: { $gte: since } });
  return payments.reduce((total, p) => total + totalDebitMinor(p), 0n);
}

/** Why this purchase must be refused, or null. The messages are shown to the holder. */
async function findProblem(card, event, totalMinor) {
  if (card.status !== CARD_STATUS.ACTIVE) return { funding: null, problem: `The card is ${card.status === CARD_STATUS.ISSUED ? 'not activated yet' : card.status}` };
  if (event.currency !== card.currency) return { funding: null, problem: `This card only pays in ${card.currency}` };

  const [today, month] = await Promise.all([spentOnCard(card.id, startOfUtc('day')), spentOnCard(card.id, startOfUtc('month'))]);
  if (month + totalMinor > BigInt(card.monthlyLimitMinor)) return { funding: null, problem: "This is over the card's monthly limit" };
  if (today + totalMinor > BigInt(card.dailyLimitMinor)) return { funding: null, problem: "This is over the card's daily limit" };

  const screening = screenPayment({ amountMinor: event.amountMinor, currency: event.currency, memo: event.merchantName });
  // A shop can't wait for a compliance review, so anything that would need one is refused.
  if (screening.status !== COMPLIANCE_SCREENING_STATUS.CLEAR) return { funding: null, problem: 'This purchase needs a review, so it cannot be paid by card' };

  try {
    const funding = await resolveFunding(card);
    await funding.assertWithinLimits(totalMinor);
    return { funding, problem: null };
  } catch (err) {
    if (err instanceof ApiError) return { funding: null, problem: err.message };
    throw err;
  }
}

async function handlePurchase(card, event) {
  const idempotencyKey = `card-${event.eventId}`;
  const repeated = await Payment.findOne({ initiatedByUserId: card.holderUserId, idempotencyKey });
  const unfinished = [PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.PENDING].includes(repeated?.status);
  if (repeated && !unfinished) {
    return repeated.status === PAYMENT_STATUS.FAILED ? declined(repeated.failureReason) : approved;
  }

  const oneTimeFeeMinor = await quoteOneTimeFee(card.holderUserId, card.currency);
  const totalMinor = BigInt(event.amountMinor) + BigInt(oneTimeFeeMinor);
  // A repeat of a message whose first handling was cut short: it had already passed the checks.
  const { funding, problem } = repeated ? { funding: await resolveFunding(card), problem: null } : await findProblem(card, event, totalMinor);

  const correlationId = `card-${event.eventId}`;
  const now = new Date();
  const payment =
    repeated ||
    (await Payment.create({
      initiatedByUserId: card.holderUserId,
      type: PAYMENT_TYPE.CARD_PURCHASE,
      rail: PAYMENT_RAIL.CARD,
      sourceWalletId: funding?.wallet?.id || null,
      cardId: card.id,
      destinationWalletId: null,
      beneficiaryId: null,
      merchantId: null,
      merchantPaymentRequestId: null,
      currency: event.currency,
      amountMinor: event.amountMinor,
      feeMinor: '0',
      providerChargeMinor: '0',
      oneTimeFeeMinor: problem ? '0' : oneTimeFeeMinor,
      memo: event.merchantName,
      status: PAYMENT_STATUS.PROCESSING,
      history: [{ status: PAYMENT_STATUS.PROCESSING, changedAt: now, changedBy: null, note: `Card ending ${card.last4}` }],
      idempotencyKey,
      correlationId,
      receiptNumber: null,
      providerRef: event.eventId,
      providerAttempts: [],
      ledgerTransactionId: null,
      failureReason: null,
    }));

  const decline = async (reason) => {
    // failPayment also leaves the one-time fee due again.
    await failPayment(payment, reason, ctx);
    return declined(reason);
  };
  if (problem) return decline(problem);

  if (BigInt(payment.oneTimeFeeMinor) > 0n && !(await claimOneTimeFee(card.holderUserId, payment.id))) {
    payment.oneTimeFeeMinor = '0'; // another payment has just taken it
    await payment.save();
  }

  try {
    const { transaction } = await postJournal({
      type: 'payment',
      idempotencyKey: `payment-${payment.id}`,
      correlationId,
      initiatedBy: String(card.holderUserId),
      metadata: { paymentId: String(payment.id), cardId: String(card.id), merchantName: event.merchantName },
      legs: [
        { ...funding.ledgerAccount, currency: card.currency, direction: 'debit', amountMinorUnits: totalDebitMinor(payment), requireSufficientFunds: true },
        {
          accountCode: suspenseCardSettlementAccountCode(card.currency),
          currency: card.currency,
          ownerType: 'internal',
          direction: 'credit',
          amountMinorUnits: BigInt(payment.amountMinor),
        },
        ...oneTimeFeeLegs(payment),
      ],
    });
    payment.ledgerTransactionId = transaction.id;
  } catch (err) {
    if (err instanceof ledgerErrors.LedgerError) {
      return decline(err.code === 'INSUFFICIENT_FUNDS' ? 'There is not enough money available' : 'The payment could not be made');
    }
    throw err; // outcome unknown: the issuer repeats the message, and the ledger key stops a second debit
  }
  await settlePayment(payment, ctx);
  return approved;
}

/** Money coming back from a shop. May be part of the purchase, and more than once; the ledger refuses more than was paid. */
async function handleRefund(card, event) {
  const payment = await Payment.findOne({ cardId: card.id, providerRef: event.purchaseEventId });
  if (!payment || ![PAYMENT_STATUS.SETTLED, PAYMENT_STATUS.REFUNDED].includes(payment.status)) return declined('No matching purchase');
  if (event.currency !== payment.currency) return declined('The refund is in a different currency from the purchase');

  let refund;
  try {
    refund = await refundTransaction({
      transactionId: payment.ledgerTransactionId,
      amountMinorUnits: BigInt(event.amountMinor),
      excludeAccountCodes: [feeRevenueAccountCode('one_time', payment.currency)],
      idempotencyKey: `card-refund-${event.eventId}`,
      correlationId: `card-${event.eventId}`,
      reason: 'Card refund',
      initiatedBy: String(card.holderUserId),
    });
  } catch (err) {
    if (err instanceof ledgerErrors.LedgerError) return declined('The refund is more than was paid');
    throw err;
  }
  if (payment.status === PAYMENT_STATUS.SETTLED) {
    applyTransition(payment, PAYMENT_STATUS.REFUNDED, { note: `Refunded by ${payment.memo}` });
    await payment.save();
  }
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_REFUNDED,
    title: 'Card refund',
    body: `${payment.memo} sent money back to your card ending ${card.last4}.`,
    paymentId: payment.id,
  });
  await recordAudit({
    actor: null,
    action: 'card.refund',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: `card-${event.eventId}`,
    after: { refundTransactionId: refund.transaction.id, amountMinor: event.amountMinor },
  });
  return approved;
}

/** Entry point for every message from the issuer. Nothing is read before the signature has been checked. */
export async function ingestCardEvent(rawBody, signature) {
  if (!cardIssuer.verifySignature(rawBody, signature)) throw ApiError.unauthorized('Invalid signature');
  let json;
  try {
    json = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw ApiError.badRequest('Malformed message');
  }
  const parsed = cardEventSchema.safeParse(json);
  if (!parsed.success) throw ApiError.badRequest('Malformed message');
  const event = parsed.data;

  const card = await Card.findOne({ issuerCardToken: event.cardToken });
  if (!card) return declined('Unknown card');
  return event.type === 'purchase' ? handlePurchase(card, event) : handleRefund(card, event);
}

/**
 * Staff tool for trying a card out before there is a real issuer: sends the
 * same signed message through the same door. Never available in production,
 * where it would let staff spend a customer's money.
 */
export async function simulatePurchase(cardId, { amountMinor, merchantName }, staffCtx) {
  if (!cardIssuer.isSandbox || env.NODE_ENV === 'production') throw ApiError.forbidden('Test purchases are only available in the sandbox');
  const card = await Card.findById(cardId);
  if (!card) throw ApiError.notFound('Card not found');
  const body = Buffer.from(
    JSON.stringify({ type: 'purchase', eventId: crypto.randomUUID(), cardToken: card.issuerCardToken, amountMinor, currency: card.currency, merchantName }),
  );
  const result = await ingestCardEvent(body, cardIssuer.sign(body));
  await recordAudit({
    actor: staffCtx.actor,
    action: 'card.test_purchase',
    entityType: 'Card',
    entityId: card.id,
    correlationId: staffCtx.correlationId,
    after: { amountMinor, merchantName, ...result },
    ipAddress: staffCtx.ipAddress,
  });
  return result;
}
