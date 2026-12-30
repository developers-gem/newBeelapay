import crypto from 'node:crypto';
import {
  postJournal,
  placeHold,
  releaseHold,
  captureHold,
  reverseTransaction,
  refundTransaction,
  errors as ledgerErrors,
} from '@beelapay/financial-core';
import {
  walletAccountCode,
  suspenseBankPayoutAccountCode,
  suspenseMobileMoneyPayoutAccountCode,
  feeRevenueAccountCode,
  providerChargeAccountCode,
  merchantSettlementAccountCode,
  merchantFeeClearingAccountCode,
} from '@beelapay/financial-core/src/chartOfAccounts.js';
import { Payment } from '../../models/payment.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { User } from '../../models/user.model.js';
import { Merchant } from '../../models/merchant.model.js';
import { MerchantPaymentRequest } from '../../models/merchantPaymentRequest.model.js';
import { ProviderCallback } from '../../models/providerCallback.model.js';
import { DeadLetter } from '../../models/deadLetter.model.js';
import { ProviderConfig } from '../../models/providerConfig.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { env } from '../../config/env.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import { SAMPLE_PROVIDER_CHARGES_MINOR } from '../../config/platformDefaults.js';
import {
  PAYMENT_TYPE,
  PAYMENT_RAIL,
  PAYMENT_STATUS,
  PAYMENT_TRANSITIONS,
  PAYMENT_TERMINAL_STATUSES,
  EXTERNAL_PAYMENT_RAILS,
  COMPLIANCE_SCREENING_STATUS,
  MERCHANT_DISCOUNT_RATE_BPS,
  DEAD_LETTER_KIND,
  DEAD_LETTER_STATUS,
  NOTIFICATION_TYPE,
  BENEFICIARY_TYPE,
} from '../../constants/payments.js';
import { WALLET_STATUS, WALLET_OWNER_TYPE } from '../../constants/finance.js';
import { MERCHANT_STATUS, QR_PAYMENT_REQUEST_STATUS } from '../../constants/merchants.js';
import * as pinService from '../auth/pin.service.js';
import * as walletLimits from '../wallet/walletLimits.js';
import * as familyAuthz from '../family/familyAuthorization.js';
import * as beneficiaryService from '../beneficiaries/beneficiary.service.js';
import { assertBankAvailable } from '../settings/settings.service.js';
import * as notificationService from '../notifications/notification.service.js';
import { sendTransactionDebitSms, sendTransactionCreditSms, sendPaymentConfirmationSms } from '../../services/sms/smsNotificationService.js';
import { quoteOneTimeFee, claimOneTimeFee, releaseOneTimeFee, isOwnOrFamilyWallet } from './oneTimeFee.js';
import { screenPayment } from './complianceScreening.js';
import { getPaymentProvider, ALL_EXTERNAL_PROVIDER_NAMES } from '../../services/paymentProviders/index.js';
import { registerCallbackHandler } from '../../services/paymentProviders/callbackDispatcher.js';

/**
 * Thin wrapper around `DeadLetter.create` that always supplies every field
 * the schema declares (status/attempts/resolvedAt/resolvedBy/resolutionNote),
 * rather than relying on Mongoose schema defaults — the in-memory test
 * double (`tests/helpers/fakeCollection.js`) does not apply schema defaults,
 * only whatever is explicitly passed to `.create()` (same lesson already
 * learned the hard way for `Family.create()` in the M03-M06 phase).
 */
async function createDeadLetter({ kind, provider, paymentId = null, payload, error }) {
  return DeadLetter.create({
    kind,
    provider,
    paymentId,
    payload,
    error,
    attempts: 1,
    status: DEAD_LETTER_STATUS.PENDING,
    resolvedAt: null,
    resolvedBy: null,
    resolutionNote: null,
  });
}

/** Same rationale as `createDeadLetter` above, for `ProviderCallback.create`. */
async function createProviderCallback({ provider, eventId, providerRef, signatureValid, payload, outcome, paymentId = null }) {
  return ProviderCallback.create({
    provider,
    eventId,
    providerRef,
    signatureValid,
    payload,
    outcome,
    paymentId,
    duplicateDeliveryCount: 0,
    processedAt: new Date(),
  });
}

/**
 * Payment Orchestration (Module M07). This is the only module that drives
 * a Payment document's `status` — every transition goes through
 * `applyTransition`, which checks `PAYMENT_TRANSITIONS` first (brief:
 * "Implement an explicit state machine and prevent invalid state
 * transitions"). It never writes a wallet balance itself: every money
 * movement is a call into `@beelapay/financial-core`'s
 * `postJournal`/`placeHold`/`captureHold`/`releaseHold` (brief's
 * non-negotiable "External providers must never directly modify wallet
 * balances. All financial movements must pass through the approved ledger
 * posting workflow.").
 */

function assertTransition(payment, toStatus) {
  const allowed = PAYMENT_TRANSITIONS[payment.status] || [];
  if (!allowed.includes(toStatus)) {
    throw ApiError.conflict(`Cannot move payment from "${payment.status}" to "${toStatus}"`, {
      code: 'INVALID_PAYMENT_TRANSITION',
      from: payment.status,
      to: toStatus,
    });
  }
}

export function applyTransition(payment, toStatus, { note = null, changedBy = null } = {}) {
  assertTransition(payment, toStatus);
  payment.status = toStatus;
  payment.history.push({ status: toStatus, changedAt: new Date(), changedBy, note });
}

function generateReceiptNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `BPY-${datePart}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/** Everything that leaves the customer's wallet: the amount, a provider's own charge, and the one-time fee on a first payment. */
export function totalDebitMinor(payment) {
  return BigInt(payment.amountMinor) + BigInt(payment.providerChargeMinor || '0') + BigInt(payment.oneTimeFeeMinor || '0');
}

export function oneTimeFeeLegs(payment) {
  const feeMinor = BigInt(payment.oneTimeFeeMinor || '0');
  if (feeMinor === 0n) return [];
  return [
    {
      accountCode: feeRevenueAccountCode('one_time', payment.currency),
      currency: payment.currency,
      ownerType: 'internal',
      direction: 'credit',
      amountMinorUnits: feeMinor,
    },
  ];
}

export function serializePayment(payment) {
  return {
    id: payment.id,
    type: payment.type,
    rail: payment.rail,
    status: payment.status,
    sourceWalletId: payment.sourceWalletId ? String(payment.sourceWalletId) : null,
    cardId: payment.cardId ? String(payment.cardId) : null,
    destinationWalletId: payment.destinationWalletId ? String(payment.destinationWalletId) : null,
    beneficiaryId: payment.beneficiaryId ? String(payment.beneficiaryId) : null,
    merchantId: payment.merchantId ? String(payment.merchantId) : null,
    merchantPaymentRequestId: payment.merchantPaymentRequestId ? String(payment.merchantPaymentRequestId) : null,
    currency: payment.currency,
    amountMinor: payment.amountMinor,
    feeMinor: payment.feeMinor,
    providerChargeMinor: payment.providerChargeMinor || '0',
    oneTimeFeeMinor: payment.oneTimeFeeMinor || '0',
    totalMinor: totalDebitMinor(payment).toString(),
    memo: payment.memo,
    receiptNumber: payment.receiptNumber,
    complianceStatus: payment.complianceStatus,
    complianceReason: payment.complianceReason,
    providerRef: payment.providerRef,
    ledgerTransactionId: payment.ledgerTransactionId,
    failureReason: payment.failureReason,
    history: payment.history.map((h) => ({ status: h.status, changedAt: h.changedAt, note: h.note })),
    correlationId: payment.correlationId,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

async function loadPaymentOr404(paymentId) {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw ApiError.notFound('Payment not found');
  return payment;
}

function assertOwnsPayment(payment, actor) {
  if (String(payment.initiatedByUserId) !== String(actor.sub)) {
    throw ApiError.forbidden('You do not have access to this payment');
  }
}

/** Loads the source wallet and checks the actor may initiate a transaction from it (own private wallet, or a shared wallet they hold 'initiate_transaction' permission on), returning its effective (possibly family-member-override) limits. */
async function resolveAndAuthorizeSourceWallet(sourceWalletId, actor) {
  const wallet = await Wallet.findById(sourceWalletId);
  if (!wallet) throw ApiError.notFound('Source wallet not found');

  let dailyLimitMinor = wallet.dailyLimitMinor;
  let monthlyLimitMinor = wallet.monthlyLimitMinor;

  if (wallet.ownerType === WALLET_OWNER_TYPE.FAMILY) {
    const member = await familyAuthz.assertFamilyMembership(wallet.familyId, actor.sub, { requirePermission: 'initiate_transaction' });
    const memberLimit = (member.limits || []).find((l) => l.currency === wallet.currency);
    if (memberLimit) {
      dailyLimitMinor = memberLimit.dailyLimitMinor;
      monthlyLimitMinor = memberLimit.monthlyLimitMinor;
    }
  } else if (String(wallet.ownerUserId) !== String(actor.sub)) {
    throw ApiError.forbidden('You do not have access to this wallet');
  } else if (wallet.ownerType === WALLET_OWNER_TYPE.SAVINGS) {
    throw ApiError.conflict("Payments can't be made from Anaya. Move the money to your own wallet first.");
  }

  if (wallet.status !== WALLET_STATUS.ACTIVE) {
    throw ApiError.conflict(`Source wallet is ${wallet.status}, not active`);
  }

  return { wallet, dailyLimitMinor, monthlyLimitMinor };
}

/**
 * Resolves what "destination" means for this payment: an internal wallet
 * (wallet-to-wallet, or a p2p transfer to another customer resolved
 * directly or via a saved internal beneficiary), or an external rail via a
 * saved external beneficiary. Returns { rail, destinationWalletId,
 * beneficiaryId, feeMinor }.
 */
async function resolveDestination({ type, sourceWallet, destinationWalletId, beneficiaryId, merchantPaymentRequest, amountMinor, actor }) {
  if (type === PAYMENT_TYPE.MERCHANT_PAYMENT) {
    const merchant = await Merchant.findById(merchantPaymentRequest.merchantId);
    if (!merchant) throw ApiError.notFound('Merchant not found');
    if (merchant.status !== MERCHANT_STATUS.ACTIVE) {
      throw ApiError.conflict(`This merchant is "${merchant.status}" and cannot currently accept payments`);
    }
    if (!merchant.settlementCurrencies.includes(sourceWallet.currency)) {
      throw ApiError.conflict(`This merchant has no settlement account activated for ${sourceWallet.currency}`);
    }
    const discountRateBps = merchant.discountRateBps ?? MERCHANT_DISCOUNT_RATE_BPS;
    const feeMinor = (BigInt(amountMinor) * BigInt(discountRateBps)) / 10000n;
    return {
      rail: PAYMENT_RAIL.MERCHANT_QR,
      destinationWalletId: null,
      beneficiaryId: null,
      feeMinor: feeMinor.toString(),
      merchantId: merchant.id,
    };
  }

  if (type === PAYMENT_TYPE.WALLET_TRANSFER) {
    if (!destinationWalletId) throw ApiError.badRequest('destinationWalletId is required for a wallet-to-wallet transfer');
    const destination = await Wallet.findById(destinationWalletId);
    if (!destination) throw ApiError.notFound('Destination wallet not found');
    // "Your own wallets" means a private wallet you own directly, or a
    // family's shared wallet you are an active member of — e.g. moving
    // funds between your own private wallet and your family's shared
    // wallet. (Comparing familyId against the source wallet's familyId
    // would never match here, since a private wallet never has one.)
    if (destination.ownerType === WALLET_OWNER_TYPE.FAMILY) {
      await familyAuthz.assertFamilyMembership(destination.familyId, actor.sub);
    } else if (String(destination.ownerUserId) !== String(actor.sub)) {
      throw ApiError.forbidden('A wallet-to-wallet transfer must be between your own wallets');
    }
    if (destination.currency !== sourceWallet.currency) {
      throw ApiError.badRequest('Cross-currency transfers must go through the FX conversion endpoint');
    }
    if (destination.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`Destination wallet is ${destination.status}, not active`);
    if (String(destination.id) === String(sourceWallet.id)) throw ApiError.badRequest('Source and destination wallets must differ');
    return { rail: PAYMENT_RAIL.INTERNAL, destinationWalletId: destination.id, beneficiaryId: null, feeMinor: '0' };
  }

  if (type === PAYMENT_TYPE.P2P_TRANSFER) {
    if (beneficiaryId) {
      const destination = await beneficiaryService.resolveInternalBeneficiaryWallet(beneficiaryId, {
        currency: sourceWallet.currency,
        ownerUserId: actor.sub,
      });
      return { rail: PAYMENT_RAIL.INTERNAL, destinationWalletId: destination.id, beneficiaryId, feeMinor: '0' };
    }
    if (!destinationWalletId) throw ApiError.badRequest('destinationWalletId or beneficiaryId is required for a BeelaPay-to-BeelaPay transfer');
    const destination = await Wallet.findById(destinationWalletId);
    if (!destination) throw ApiError.notFound('Destination wallet not found');
    if (destination.currency !== sourceWallet.currency) {
      throw ApiError.badRequest('Cross-currency transfers must go through the FX conversion endpoint');
    }
    if (destination.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`Destination wallet is ${destination.status}, not active`);
    if (String(destination.id) === String(sourceWallet.id)) throw ApiError.badRequest('Source and destination wallets must differ');
    return { rail: PAYMENT_RAIL.INTERNAL, destinationWalletId: destination.id, beneficiaryId: null, feeMinor: '0' };
  }

  // EXTERNAL_PAYOUT
  if (!beneficiaryId) throw ApiError.badRequest('beneficiaryId is required for an external payout');
  const beneficiary = await beneficiaryService.loadExternalBeneficiaryOr404(beneficiaryId, actor.sub);
  if (!EXTERNAL_PAYMENT_RAILS.includes(beneficiary.type)) {
    throw ApiError.badRequest(`Unsupported external payout rail "${beneficiary.type}"`);
  }
  if (beneficiary.currency !== sourceWallet.currency) {
    throw ApiError.badRequest('The beneficiary is configured for a different currency than the source wallet');
  }
  if (beneficiary.type === BENEFICIARY_TYPE.BANK_SSIPSS) await assertBankAvailable(beneficiary.bankCode);
  const { chargeMinor } = providerCharges(beneficiary.type, await getPaymentProvider(beneficiary.type).getConfig());
  return {
    rail: beneficiary.type,
    destinationWalletId: null,
    beneficiaryId,
    feeMinor: '0',
    providerChargeMinor: chargeMinor[sourceWallet.currency] || '0',
  };
}

/**
 * Payment initiation (functionality item 4). Validates the request and
 * creates the Payment document already past INITIATED/VALIDATED — request-
 * level problems (bad wallet, inactive currency, unknown beneficiary) are
 * plain 4xx errors rather than a persisted-then-rejected record, since they
 * never represented a real customer attempt to move money. Idempotent: a
 * retried initiation with the same Idempotency-Key returns the original
 * payment rather than creating a second one.
 */
export async function initiatePayment(input, ctx) {
  const { type, sourceWalletId, destinationWalletId, beneficiaryId, merchantPaymentRequestId, memo, idempotencyKey } = input;
  let { amountMinor, currency } = input;
  if (!idempotencyKey) throw ApiError.badRequest('An Idempotency-Key header is required for money-moving requests');

  // Scoped to the caller: a key is only unique per customer, and must never
  // surface someone else's payment.
  const existing = await Payment.findOne({ idempotencyKey, initiatedByUserId: ctx.actor.sub });
  if (existing) return serializePayment(existing);

  if (!Object.values(PAYMENT_TYPE).includes(type)) throw ApiError.badRequest(`Unknown payment type "${type}"`);

  // Merchant payments (M08) resolve their currency and, for a fixed-amount
  // QR/payment request, their amount from the request itself — never from
  // client-supplied input, so a tampered client can't under/overpay a
  // fixed-price request. A request that has already been claimed by an
  // earlier payment attempt (paymentId already set) can never be claimed
  // again — this, not a database-only constraint, is what actually
  // prevents a duplicate payment against the same reference, since the
  // in-memory test fake does not enforce unique indexes (see
  // merchantPaymentRequest.model.js's header comment).
  let merchantPaymentRequest = null;
  if (type === PAYMENT_TYPE.MERCHANT_PAYMENT) {
    if (!merchantPaymentRequestId) throw ApiError.badRequest('merchantPaymentRequestId is required for a merchant payment');
    merchantPaymentRequest = await MerchantPaymentRequest.findById(merchantPaymentRequestId);
    if (!merchantPaymentRequest) throw ApiError.notFound('Payment request not found');
    if (merchantPaymentRequest.status === QR_PAYMENT_REQUEST_STATUS.ACTIVE && new Date(merchantPaymentRequest.expiresAt) < new Date()) {
      merchantPaymentRequest.status = QR_PAYMENT_REQUEST_STATUS.EXPIRED;
      await merchantPaymentRequest.save();
    }
    if (merchantPaymentRequest.paymentId || merchantPaymentRequest.status !== QR_PAYMENT_REQUEST_STATUS.ACTIVE) {
      throw ApiError.conflict(`This payment request is "${merchantPaymentRequest.status}" and can no longer be paid`, {
        code: 'PAYMENT_REQUEST_NOT_PAYABLE',
      });
    }
    currency = merchantPaymentRequest.currency;
    if (merchantPaymentRequest.amountMinor) {
      amountMinor = merchantPaymentRequest.amountMinor;
    } else if (!amountMinor) {
      throw ApiError.badRequest('This is an open payment request — amountMinor is required');
    }
  }

  assertCurrencyActive(currency);
  if (!/^\d+$/.test(String(amountMinor)) || BigInt(amountMinor) <= 0n) {
    throw ApiError.badRequest('amountMinor must be a positive integer minor-units string');
  }

  const { wallet: sourceWallet } = await resolveAndAuthorizeSourceWallet(sourceWalletId, ctx.actor);
  if (sourceWallet.currency !== currency) {
    throw ApiError.badRequest('currency must match the source wallet\'s currency');
  }

  const { rail, destinationWalletId: resolvedDestinationWalletId, beneficiaryId: resolvedBeneficiaryId, feeMinor, providerChargeMinor = '0', merchantId } =
    await resolveDestination({ type, sourceWallet, destinationWalletId, beneficiaryId, merchantPaymentRequest, amountMinor, actor: ctx.actor });

  const destinationWallet = resolvedDestinationWalletId ? await Wallet.findById(resolvedDestinationWalletId) : null;
  const staysInFamily = destinationWallet && (await isOwnOrFamilyWallet(destinationWallet, ctx.actor.sub));
  const oneTimeFeeMinor = staysInFamily ? '0' : await quoteOneTimeFee(ctx.actor.sub, currency);

  const payment = await Payment.create({
    initiatedByUserId: ctx.actor.sub,
    type,
    rail,
    sourceWalletId: sourceWallet.id,
    destinationWalletId: resolvedDestinationWalletId,
    beneficiaryId: resolvedBeneficiaryId,
    merchantId: merchantId || null,
    merchantPaymentRequestId: merchantPaymentRequest ? merchantPaymentRequest.id : null,
    currency,
    amountMinor: String(amountMinor),
    feeMinor,
    providerChargeMinor,
    oneTimeFeeMinor,
    memo: memo || null,
    idempotencyKey,
    correlationId: ctx.correlationId,
    status: PAYMENT_STATUS.INITIATED,
    history: [{ status: PAYMENT_STATUS.INITIATED, changedAt: new Date(), changedBy: ctx.actor.sub, note: null }],
    receiptNumber: null,
    pinVerifiedAt: null,
    complianceStatus: null,
    complianceReason: null,
    complianceDecidedAt: null,
    complianceDecidedBy: null,
    holdId: null,
    providerRef: null,
    providerAttempts: [],
    ledgerTransactionId: null,
    failureReason: null,
    reversalOfPaymentId: null,
    reversedByPaymentId: null,
  });

  if (merchantPaymentRequest) {
    merchantPaymentRequest.paymentId = payment.id;
    await merchantPaymentRequest.save();
  }

  applyTransition(payment, PAYMENT_STATUS.VALIDATED, { changedBy: ctx.actor.sub });
  await payment.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'payment.initiated',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: serializePayment(payment),
  });

  return serializePayment(payment);
}

/**
 * Payment confirmation (functionality item 5): PIN verification
 * (item 6) → transaction-limit check (item 7) → compliance screening
 * (item 8) → authorization (item 9) → execution (item 10), continuing
 * straight through to settlement for an internal rail or to the
 * provider-callback-awaiting PROCESSING state for an external rail.
 */
export async function confirmPayment(paymentId, { pin }, ctx) {
  const payment = await loadPaymentOr404(paymentId);
  assertOwnsPayment(payment, ctx.actor);
  if (payment.status !== PAYMENT_STATUS.VALIDATED) {
    throw ApiError.conflict(`Payment is "${payment.status}" and cannot be confirmed from this state`);
  }

  await pinService.verifyPin(ctx.actor.sub, pin, ctx);
  payment.pinVerifiedAt = new Date();

  const { wallet: sourceWallet, dailyLimitMinor, monthlyLimitMinor } = await resolveAndAuthorizeSourceWallet(payment.sourceWalletId, ctx.actor);
  await walletLimits.assertWithinLimits({
    walletId: sourceWallet.id,
    currency: sourceWallet.currency,
    dailyLimitMinor,
    monthlyLimitMinor,
    amountMinorUnits: totalDebitMinor(payment),
  });

  let beneficiaryLabel = null;
  if (payment.beneficiaryId) {
    const beneficiary = await beneficiaryService
      .listBeneficiaries(payment.initiatedByUserId)
      .then((list) => list.find((b) => b.id === String(payment.beneficiaryId)));
    beneficiaryLabel = beneficiary?.label || null;
  }

  const screening = screenPayment({
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    memo: payment.memo,
    beneficiaryLabel,
  });
  payment.complianceStatus = screening.status;
  payment.complianceReason = screening.reason;

  if (screening.status === COMPLIANCE_SCREENING_STATUS.UNDER_REVIEW) {
    applyTransition(payment, PAYMENT_STATUS.UNDER_REVIEW, { note: screening.reason, changedBy: ctx.actor.sub });
    await payment.save();
    await notificationService.notify({
      userId: payment.initiatedByUserId,
      type: NOTIFICATION_TYPE.PAYMENT_UNDER_REVIEW,
      title: 'Payment under review',
      body: `Your payment of ${payment.amountMinor} ${payment.currency} (minor units) is under compliance review.`,
      paymentId: payment.id,
    });
    await recordAudit({
      actor: ctx.actor,
      action: 'payment.flagged_for_review',
      entityType: 'Payment',
      entityId: payment.id,
      correlationId: ctx.correlationId,
      after: serializePayment(payment),
    });
    return serializePayment(payment);
  }

  applyTransition(payment, PAYMENT_STATUS.AUTHORIZED, { changedBy: ctx.actor.sub });
  await payment.save();
  await recordAudit({
    actor: ctx.actor,
    action: 'payment.authorized',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
  });

  await executePayment(payment, ctx);
  return serializePayment(payment);
}

/**
 * Payment execution (functionality item 10). Internal rails settle
 * instantly; external rails place a hold and await a provider callback.
 *
 * A LedgerError (e.g. insufficient funds) means the ledger definitively
 * refused and rolled back, so the payment is failed before the error is
 * passed on. Any other error (e.g. a dropped DB connection) leaves the
 * outcome unknown — the posting may have committed — so the payment is
 * deliberately not marked failed.
 */
async function executePayment(payment, ctx) {
  // The fee shown before the PIN is the most this payment can add: it is
  // dropped if another payment has taken it since, and never introduced here.
  if (BigInt(payment.oneTimeFeeMinor || '0') > 0n && !(await claimOneTimeFee(payment.initiatedByUserId, payment.id))) {
    payment.oneTimeFeeMinor = '0';
  }
  applyTransition(payment, PAYMENT_STATUS.PROCESSING, { changedBy: ctx.actor?.sub || null });
  await payment.save();
  try {
    await postOrDispatchPayment(payment, ctx);
  } catch (err) {
    if (err instanceof ledgerErrors.LedgerError && payment.status === PAYMENT_STATUS.PROCESSING) {
      const reason = err.code === 'INSUFFICIENT_FUNDS' ? 'Insufficient available funds' : 'The ledger rejected this payment';
      await failPayment(payment, reason, ctx);
    }
    throw err;
  }
}

async function postOrDispatchPayment(payment, ctx) {

  if (payment.rail === PAYMENT_RAIL.MERCHANT_QR) {
    const netMinor = BigInt(payment.amountMinor) - BigInt(payment.feeMinor);
    const legs = [
      {
        accountCode: walletAccountCode(payment.sourceWalletId, payment.currency),
        currency: payment.currency,
        ownerType: 'customer',
        ownerId: payment.sourceWalletId,
        direction: 'debit',
        amountMinorUnits: totalDebitMinor(payment),
        walletId: payment.sourceWalletId,
        requireSufficientFunds: true,
      },
      {
        accountCode: merchantSettlementAccountCode(payment.merchantId, payment.currency),
        currency: payment.currency,
        ownerType: 'merchant',
        ownerId: String(payment.merchantId),
        direction: 'credit',
        amountMinorUnits: netMinor,
      },
      ...oneTimeFeeLegs(payment),
    ];
    if (BigInt(payment.feeMinor) > 0n) {
      legs.push({
        accountCode: merchantFeeClearingAccountCode(payment.currency),
        currency: payment.currency,
        ownerType: 'internal',
        direction: 'credit',
        amountMinorUnits: BigInt(payment.feeMinor),
      });
    }
    const result = await postJournal({
      type: 'payment',
      idempotencyKey: `payment-${payment.id}`,
      correlationId: payment.correlationId,
      initiatedBy: String(payment.initiatedByUserId),
      metadata: { paymentId: String(payment.id), merchantId: String(payment.merchantId), memo: payment.memo },
      legs,
    });
    payment.ledgerTransactionId = result.transaction.id;
    await settlePayment(payment, ctx);

    if (payment.merchantPaymentRequestId) {
      const request = await MerchantPaymentRequest.findById(payment.merchantPaymentRequestId);
      if (request) {
        request.status = QR_PAYMENT_REQUEST_STATUS.PAID;
        request.paidAt = new Date();
        await request.save();
      }
    }
    return;
  }

  if (payment.rail === PAYMENT_RAIL.INTERNAL) {
    const ledgerType = payment.type === PAYMENT_TYPE.P2P_TRANSFER ? 'payment' : 'transfer';
    const result = await postJournal({
      type: ledgerType,
      idempotencyKey: `payment-${payment.id}`,
      correlationId: payment.correlationId,
      initiatedBy: String(payment.initiatedByUserId),
      metadata: { paymentId: String(payment.id), memo: payment.memo },
      legs: [
        {
          accountCode: walletAccountCode(payment.sourceWalletId, payment.currency),
          currency: payment.currency,
          ownerType: 'customer',
          ownerId: payment.sourceWalletId,
          direction: 'debit',
          amountMinorUnits: totalDebitMinor(payment),
          walletId: payment.sourceWalletId,
          requireSufficientFunds: true,
        },
        {
          accountCode: walletAccountCode(payment.destinationWalletId, payment.currency),
          currency: payment.currency,
          ownerType: 'customer',
          ownerId: payment.destinationWalletId,
          direction: 'credit',
          amountMinorUnits: BigInt(payment.amountMinor),
          walletId: payment.destinationWalletId,
        },
        ...oneTimeFeeLegs(payment),
      ],
    });
    payment.ledgerTransactionId = result.transaction.id;
    await settlePayment(payment, ctx);
    return;
  }

  // External rail: reserve the full debit (fee included) with a hold before ever
  // calling the provider, so they cannot be double-spent while awaiting an
  // asynchronous callback.
  const hold = await placeHold({
    accountCode: walletAccountCode(payment.sourceWalletId, payment.currency),
    accountType: 'liability',
    currency: payment.currency,
    ownerType: 'customer',
    ownerId: payment.sourceWalletId,
    walletId: payment.sourceWalletId,
    amountMinorUnits: totalDebitMinor(payment),
    reason: `payment:${payment.id}`,
    idempotencyKey: `hold-${payment.id}`,
  });
  payment.holdId = String(hold.id);
  await payment.save();

  let beneficiary = null;
  if (payment.beneficiaryId) {
    const list = await beneficiaryService.listBeneficiaries(payment.initiatedByUserId);
    beneficiary = list.find((b) => b.id === String(payment.beneficiaryId)) || null;
  }

  const provider = getPaymentProvider(payment.rail);
  const attemptNumber = payment.providerAttempts.length + 1;
  try {
    const result = await provider.initiatePayout({
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      beneficiary,
      correlationId: payment.correlationId,
      idempotencyKey: `payout-${payment.id}`,
    });

    if (result.status === 'accepted') {
      payment.providerRef = result.providerRef;
      payment.providerAttempts.push({ attemptNumber, outcome: 'accepted', providerRef: result.providerRef });
      await payment.save();
      // Stays PROCESSING — the provider's (possibly self-delivered, mock)
      // webhook callback is what moves it to POSTED/SETTLED or FAILED.
      return;
    }

    payment.providerAttempts.push({
      attemptNumber,
      outcome: 'rejected',
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
    });
    await releaseHold({ holdId: hold.id, walletId: payment.sourceWalletId });
    await failPayment(payment, result.errorMessage || 'Provider rejected the payout', ctx);
  } catch (err) {
    const outcome = err.code === 'PROVIDER_OUTAGE' ? 'outage' : 'error';
    payment.providerAttempts.push({ attemptNumber, outcome, errorMessage: err.message });
    await releaseHold({ holdId: hold.id, walletId: payment.sourceWalletId }).catch(() => {});
    await failPayment(payment, err.message, ctx);
  }
}

/**
 * Best-effort SMS notification fan-out for a just-settled payment (Module
 * M09 — "Transaction debit", "Transaction credit", "Payment confirmation").
 * Deliberately never allowed to fail the settlement itself: SMS delivery is
 * notification, not part of the money-moving transaction, so every send
 * here is wrapped so a simulated/real SMS failure can never roll back or
 * even be visible as an error to a payment that has already settled.
 */
async function sendSettlementSms(payment) {
  try {
    const payer = await User.findById(payment.initiatedByUserId);
    if (payer) {
      await sendTransactionDebitSms({
        userId: payer.id,
        to: payer.phone,
        amountMinor: totalDebitMinor(payment).toString(),
        currency: payment.currency,
        balanceMinor: 'see wallet balance',
        correlationId: payment.correlationId,
      });
      await sendPaymentConfirmationSms({
        userId: payer.id,
        to: payer.phone,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        receiptNumber: payment.receiptNumber,
        correlationId: payment.correlationId,
      });
    }

    if (payment.destinationWalletId) {
      const destinationWallet = await Wallet.findById(payment.destinationWalletId);
      if (destinationWallet && destinationWallet.ownerType === WALLET_OWNER_TYPE.USER && destinationWallet.ownerUserId) {
        const recipient = await User.findById(destinationWallet.ownerUserId);
        if (recipient) {
          await sendTransactionCreditSms({
            userId: recipient.id,
            to: recipient.phone,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            balanceMinor: 'see wallet balance',
            correlationId: payment.correlationId,
          });
        }
      }
    }
  } catch {
    // Best-effort — never let an SMS failure affect a payment that has
    // already settled through the ledger.
  }
}

export async function settlePayment(payment, ctx) {
  applyTransition(payment, PAYMENT_STATUS.POSTED, { changedBy: ctx?.actor?.sub || null });
  applyTransition(payment, PAYMENT_STATUS.SETTLED, { changedBy: ctx?.actor?.sub || null });
  payment.receiptNumber = generateReceiptNumber();
  await payment.save();
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_SETTLED,
    title: 'Payment settled',
    body: `Your payment of ${payment.amountMinor} ${payment.currency} (minor units) has settled. Receipt ${payment.receiptNumber}.`,
    paymentId: payment.id,
  });
  await sendSettlementSms(payment);
  await recordAudit({
    actor: ctx?.actor || { sub: payment.initiatedByUserId },
    action: 'payment.settled',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: payment.correlationId,
    after: serializePayment(payment),
  });
}

/** Leaves the one-time fee due again when the payment that carried it did not succeed after all. */
async function returnOneTimeFee(payment) {
  if (BigInt(payment.oneTimeFeeMinor || '0') > 0n) await releaseOneTimeFee(payment.initiatedByUserId, payment.id);
}

/** Frees a merchant payment request whose payment attempt ended without moving money, so the customer can try again. */
async function releaseMerchantPaymentRequest(payment) {
  if (!payment.merchantPaymentRequestId) return;
  const request = await MerchantPaymentRequest.findById(payment.merchantPaymentRequestId);
  if (!request || request.status !== QR_PAYMENT_REQUEST_STATUS.ACTIVE || String(request.paymentId) !== String(payment.id)) return;
  request.paymentId = null;
  await request.save();
}

export async function failPayment(payment, reason, ctx) {
  applyTransition(payment, PAYMENT_STATUS.FAILED, { note: reason, changedBy: ctx?.actor?.sub || null });
  payment.failureReason = reason;
  await payment.save();
  await returnOneTimeFee(payment);
  await releaseMerchantPaymentRequest(payment);
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_FAILED,
    title: 'Payment failed',
    body: `Your payment of ${payment.amountMinor} ${payment.currency} (minor units) failed: ${reason}`,
    paymentId: payment.id,
  });
  await recordAudit({
    actor: ctx?.actor || { sub: payment.initiatedByUserId },
    action: 'payment.failed',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: payment.correlationId,
    after: { reason },
  });
}

function suspenseAccountCodeForRail(rail, currency) {
  if (rail === PAYMENT_RAIL.BANK_SSIPSS) return suspenseBankPayoutAccountCode(currency);
  return suspenseMobileMoneyPayoutAccountCode(currency);
}

/** What happens once an external payout's outcome is known — from a verified provider callback, or from a manual admin decision (functionality item 13/14, and the "manual exception recovery" security requirement). */
async function applyExternalPayoutOutcome(payment, outcome, { note = null, actor = null } = {}) {
  if (outcome === 'success') {
    const legs = [
      {
        accountCode: walletAccountCode(payment.sourceWalletId, payment.currency),
        currency: payment.currency,
        ownerType: 'customer',
        ownerId: payment.sourceWalletId,
        direction: 'debit',
        amountMinorUnits: totalDebitMinor(payment),
        walletId: payment.sourceWalletId,
      },
      {
        accountCode: suspenseAccountCodeForRail(payment.rail, payment.currency),
        currency: payment.currency,
        ownerType: 'internal',
        direction: 'credit',
        amountMinorUnits: BigInt(payment.amountMinor),
      },
      ...oneTimeFeeLegs(payment),
    ];
    if (BigInt(payment.providerChargeMinor || '0') > 0n) {
      legs.push({
        accountCode: providerChargeAccountCode(payment.rail, payment.currency),
        currency: payment.currency,
        ownerType: 'internal',
        direction: 'credit',
        amountMinorUnits: BigInt(payment.providerChargeMinor),
      });
    }

    const result = await captureHold({
      holdId: payment.holdId,
      walletId: payment.sourceWalletId,
      postingCommand: {
        type: 'payout',
        idempotencyKey: `payment-${payment.id}`,
        correlationId: payment.correlationId,
        initiatedBy: String(payment.initiatedByUserId),
        metadata: { paymentId: String(payment.id), providerRef: payment.providerRef, note },
        legs,
      },
    });
    payment.ledgerTransactionId = result.transaction.id;
    await settlePayment(payment, { actor });
    return;
  }

  await releaseHold({ holdId: payment.holdId, walletId: payment.sourceWalletId });
  await failPayment(payment, note || 'Provider reported failure', { actor });
}

/**
 * Entry point for a provider callback, whichever way it arrives — a real
 * HTTP POST to /webhooks/payments/:provider, or a mock provider's
 * in-process self-delivery (see callbackDispatcher.js). Both paths run the
 * exact same signature verification and replay/idempotency protection.
 */
export async function ingestProviderCallback(provider, rawBody, signatureHeader) {
  const adapter = getPaymentProvider(provider);
  const signatureValid = adapter.verifySignature(rawBody, signatureHeader);
  const bodyString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;

  let payload = null;
  try {
    payload = JSON.parse(bodyString);
  } catch {
    payload = null;
  }

  if (!signatureValid || !payload) {
    await createDeadLetter({
      kind: DEAD_LETTER_KIND.INVALID_SIGNATURE,
      provider,
      payload: payload || { raw: bodyString },
      error: !signatureValid ? 'Webhook signature verification failed' : 'Malformed callback payload',
    });
    return { outcome: 'invalid_signature' };
  }

  const existing = await ProviderCallback.findOne({ provider, eventId: payload.eventId });
  if (existing) {
    existing.duplicateDeliveryCount += 1;
    await existing.save();
    return { outcome: 'duplicate' };
  }

  const payment = await Payment.findOne({ providerRef: payload.providerRef, rail: provider });
  if (!payment || PAYMENT_TERMINAL_STATUSES.includes(payment.status) || payment.status === PAYMENT_STATUS.SETTLED) {
    await createProviderCallback({
      provider,
      eventId: payload.eventId,
      providerRef: payload.providerRef,
      signatureValid: true,
      payload,
      outcome: 'unmatched',
      paymentId: payment?.id || null,
    });
    await createDeadLetter({
      kind: DEAD_LETTER_KIND.UNMATCHED_CALLBACK,
      provider,
      paymentId: payment?.id || null,
      payload,
      error: payment ? `Payment is already "${payment.status}"` : 'No payment matches this providerRef',
    });
    return { outcome: 'unmatched' };
  }

  try {
    await createProviderCallback({
      provider,
      eventId: payload.eventId,
      providerRef: payload.providerRef,
      signatureValid: true,
      payload,
      outcome: 'applied',
      paymentId: payment.id,
    });
    await applyExternalPayoutOutcome(payment, payload.outcome === 'success' ? 'success' : 'failure', {
      note: payload.outcome === 'success' ? null : payload.errorMessage || 'Provider callback reported failure',
    });
    return { outcome: 'applied' };
  } catch (err) {
    await createDeadLetter({
      kind: DEAD_LETTER_KIND.PROCESSING_ERROR,
      provider,
      paymentId: payment.id,
      payload,
      error: err.message,
    });
    return { outcome: 'error' };
  }
}

registerCallbackHandler(ingestProviderCallback);

export async function getPayment(paymentId, actor) {
  const payment = await loadPaymentOr404(paymentId);
  assertOwnsPayment(payment, actor);
  return serializePayment(payment);
}

export async function listPaymentsForUser(userId, { limit = 50 } = {}) {
  const payments = await Payment.find({ initiatedByUserId: userId }).sort({ createdAt: -1 }).limit(limit);
  return payments.map(serializePayment);
}

/** What the customer's next payment to someone else will add, for screens that show the cost before starting it. */
export async function getOneTimeFee(currency, actor) {
  assertCurrencyActive(currency);
  return { currency, amountMinor: await quoteOneTimeFee(actor.sub, currency) };
}

export async function getReceipt(paymentId, actor) {
  const payment = await loadPaymentOr404(paymentId);
  assertOwnsPayment(payment, actor);
  if (payment.status !== PAYMENT_STATUS.SETTLED) {
    throw ApiError.conflict('A receipt is only available once a payment has settled');
  }
  return {
    receiptNumber: payment.receiptNumber,
    paymentId: payment.id,
    type: payment.type,
    rail: payment.rail,
    amountMinor: payment.amountMinor,
    feeMinor: payment.feeMinor,
    providerChargeMinor: payment.providerChargeMinor || '0',
    oneTimeFeeMinor: payment.oneTimeFeeMinor || '0',
    totalMinor: totalDebitMinor(payment).toString(),
    currency: payment.currency,
    memo: payment.memo,
    settledAt: payment.history.find((h) => h.status === PAYMENT_STATUS.SETTLED)?.changedAt || payment.updatedAt,
    ledgerTransactionId: payment.ledgerTransactionId,
  };
}

// ---------------------------------------------------------------------------
// Admin: compliance review decisions, reversal/refund, dead-letter recovery,
// manual exception recovery, and provider-config (monitoring dashboard).
// ---------------------------------------------------------------------------

export async function decideComplianceReview(paymentId, { decision, note }, ctx) {
  const payment = await loadPaymentOr404(paymentId);
  if (payment.status !== PAYMENT_STATUS.UNDER_REVIEW) {
    throw ApiError.conflict(`Payment is "${payment.status}", not under review`);
  }

  if (decision === 'approve') {
    // The wallet may have been frozen while the payment sat in review.
    const sourceWallet = await Wallet.findById(payment.sourceWalletId);
    if (sourceWallet?.status !== WALLET_STATUS.ACTIVE) {
      throw ApiError.conflict(`Source wallet is ${sourceWallet?.status || 'missing'}, not active — this payment can only be rejected`);
    }
  }

  payment.complianceDecidedAt = new Date();
  payment.complianceDecidedBy = ctx.actor.sub;

  if (decision === 'approve') {
    applyTransition(payment, PAYMENT_STATUS.AUTHORIZED, { note, changedBy: ctx.actor.sub });
    await payment.save();
    await recordAudit({
      actor: ctx.actor,
      action: 'payment.compliance_approved',
      entityType: 'Payment',
      entityId: payment.id,
      correlationId: ctx.correlationId,
    });
    await executePayment(payment, ctx);
    return serializePayment(payment);
  }

  applyTransition(payment, PAYMENT_STATUS.REJECTED, { note, changedBy: ctx.actor.sub });
  await payment.save();
  await releaseMerchantPaymentRequest(payment);
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_FAILED,
    title: 'Payment rejected',
    body: `Your payment of ${payment.amountMinor} ${payment.currency} (minor units) was rejected by compliance review.`,
    paymentId: payment.id,
  });
  await recordAudit({
    actor: ctx.actor,
    action: 'payment.compliance_rejected',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: { note },
  });
  return serializePayment(payment);
}

export async function adminListPayments({ status, limit = 100 } = {}) {
  const query = status ? { status } : {};
  const payments = await Payment.find(query).sort({ createdAt: -1 }).limit(limit);
  return payments.map(serializePayment);
}

export async function adminGetPayment(paymentId) {
  const payment = await loadPaymentOr404(paymentId);
  return serializePayment(payment);
}

/** Reversal (functionality item 14) for an already-settled payment — a new compensating ledger transaction, never an edit/delete of the original (financial-core enforces this at the DB level regardless). */
export async function adminReversePayment(paymentId, { reason }, ctx) {
  const payment = await loadPaymentOr404(paymentId);
  if (payment.status !== PAYMENT_STATUS.SETTLED) throw ApiError.conflict('Only a settled payment can be reversed');

  const result = await reverseTransaction({
    transactionId: payment.ledgerTransactionId,
    idempotencyKey: `payment-reversal-${payment.id}`,
    correlationId: ctx.correlationId,
    reason,
    initiatedBy: String(ctx.actor.sub),
  });
  await finishReversal(payment, { reason, reversalTransactionId: result.transaction.id }, ctx);
  return serializePayment(payment);
}

async function finishReversal(payment, { reason, reversalTransactionId = null }, ctx) {
  applyTransition(payment, PAYMENT_STATUS.REVERSED, { note: reason, changedBy: ctx.actor.sub });
  await payment.save();
  await returnOneTimeFee(payment); // the ledger reversal has already paid it back
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_REVERSED,
    title: 'Payment reversed',
    body: `Your payment ${payment.receiptNumber || payment.id} was reversed: ${reason}`,
    paymentId: payment.id,
  });
  await recordAudit({
    actor: ctx.actor,
    action: 'payment.reversed',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: { reversalTransactionId, reason },
    ipAddress: ctx.ipAddress,
  });
}

/**
 * Keeps a Payment in step when its underlying ledger transaction is reversed
 * from the ledger console rather than from the payment itself.
 */
export async function markReversedFromLedger(paymentId, ledgerTransactionId, { reason }, ctx) {
  const payment = await Payment.findById(paymentId);
  if (!payment || payment.ledgerTransactionId !== ledgerTransactionId || payment.status !== PAYMENT_STATUS.SETTLED) return;
  await finishReversal(payment, { reason }, ctx);
}

/**
 * Refund (functionality item 14) for an already-settled payment.
 * financial-core's generic `refundTransaction` splits a refund across the
 * original credit legs, which covers internal transfers and payouts. A
 * merchant QR payment is handled explicitly instead, because the merchant's
 * settlement balance must be funds-checked before it is debited: this
 * splits the refunded amount back out across the wallet/
 * merchant-settlement/fee-clearing legs it was originally posted across,
 * proportional to the amount being refunded — a full refund gives the whole
 * fee back too; a partial refund gives back a proportional slice, so
 * Beelapay never keeps fee revenue on money it has handed back.
 * The one-time fee and a provider's own charge are not part of a refund: that
 * payment did go through. To return them as well, reverse the payment instead.
 */
export async function adminRefundPayment(paymentId, { amountMinor, reason }, ctx) {
  const payment = await loadPaymentOr404(paymentId);
  if (payment.status !== PAYMENT_STATUS.SETTLED) throw ApiError.conflict('Only a settled payment can be refunded');

  const refundAmountMinor = BigInt(amountMinor || payment.amountMinor);
  if (refundAmountMinor <= 0n || refundAmountMinor > BigInt(payment.amountMinor)) {
    throw ApiError.badRequest(`Refund amount must be > 0 and <= the original payment amount (${payment.amountMinor})`);
  }

  let result;
  if (payment.rail === PAYMENT_RAIL.MERCHANT_QR) {
    const originalFeeMinor = BigInt(payment.feeMinor || '0');
    const refundFeeMinor = (refundAmountMinor * originalFeeMinor) / BigInt(payment.amountMinor);
    const refundNetMinor = refundAmountMinor - refundFeeMinor;

    const legs = [
      {
        accountCode: merchantSettlementAccountCode(payment.merchantId, payment.currency),
        currency: payment.currency,
        ownerType: 'merchant',
        ownerId: String(payment.merchantId),
        direction: 'debit',
        amountMinorUnits: refundNetMinor,
        requireSufficientFunds: true,
      },
      {
        accountCode: walletAccountCode(payment.sourceWalletId, payment.currency),
        currency: payment.currency,
        ownerType: 'customer',
        ownerId: payment.sourceWalletId,
        direction: 'credit',
        amountMinorUnits: refundAmountMinor,
        walletId: payment.sourceWalletId,
      },
    ];
    if (refundFeeMinor > 0n) {
      legs.push({
        accountCode: merchantFeeClearingAccountCode(payment.currency),
        currency: payment.currency,
        ownerType: 'internal',
        direction: 'debit',
        amountMinorUnits: refundFeeMinor,
      });
    }
    result = await postJournal({
      type: 'refund',
      idempotencyKey: `payment-refund-${payment.id}-${refundAmountMinor}`,
      correlationId: ctx.correlationId,
      initiatedBy: String(ctx.actor.sub),
      reversesTransactionId: payment.ledgerTransactionId,
      metadata: { paymentId: String(payment.id), merchantId: String(payment.merchantId), reason },
      legs,
    });
  } else {
    result = await refundTransaction({
      transactionId: payment.ledgerTransactionId,
      amountMinorUnits: refundAmountMinor,
      excludeAccountCodes: [feeRevenueAccountCode('one_time', payment.currency), providerChargeAccountCode(payment.rail, payment.currency)],
      idempotencyKey: `payment-refund-${payment.id}-${refundAmountMinor}`,
      correlationId: ctx.correlationId,
      reason,
      initiatedBy: String(ctx.actor.sub),
    });
  }

  applyTransition(payment, PAYMENT_STATUS.REFUNDED, { note: reason, changedBy: ctx.actor.sub });
  await payment.save();
  await notificationService.notify({
    userId: payment.initiatedByUserId,
    type: NOTIFICATION_TYPE.PAYMENT_REFUNDED,
    title: 'Payment refunded',
    body: `Your payment ${payment.receiptNumber || payment.id} was refunded: ${reason}`,
    paymentId: payment.id,
  });
  await recordAudit({
    actor: ctx.actor,
    action: 'payment.refunded',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: { refundTransactionId: result.transaction.id, reason },
    ipAddress: ctx.ipAddress,
  });
  return serializePayment(payment);
}

/** Manual exception recovery (security requirement) — an operator resolves a stuck external payout (e.g. a simulated provider timeout, which never generates a callback) without waiting for one. */
export async function adminManuallyResolvePayment(paymentId, { outcome, note }, ctx) {
  const payment = await loadPaymentOr404(paymentId);
  if (![PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.PENDING].includes(payment.status)) {
    throw ApiError.conflict(`Payment is "${payment.status}" — only a stuck PROCESSING/PENDING payment can be manually resolved`);
  }
  if (!payment.holdId) throw ApiError.conflict('This payment has no external-rail hold to resolve (it may be an internal-rail payment)');

  await applyExternalPayoutOutcome(payment, outcome === 'success' ? 'success' : 'failure', { note, actor: ctx.actor });
  await recordAudit({
    actor: ctx.actor,
    action: 'payment.manually_resolved',
    entityType: 'Payment',
    entityId: payment.id,
    correlationId: ctx.correlationId,
    after: { outcome, note },
  });
  return serializePayment(payment);
}

/** Finds PROCESSING/external payments that have gone quiet past the staleness threshold (e.g. a simulated provider timeout) and dead-letters them for manual exception recovery, moving PROCESSING to PENDING to make the stall visible. */
export async function sweepStalePendingPayments(ctx) {
  const staleBeforeMs = Date.now() - env.PAYMENT_STALE_PENDING_MINUTES * 60 * 1000;
  // Staleness is filtered in application code (rather than a query-level
  // `$lt`) so this works identically whether Payment is backed by a real
  // MongoDB or the in-memory test fake — same convention already
  // established in otp.service.js#requestOtp for its resend cooldown.
  const allCandidates = await Payment.find({
    status: { $in: [PAYMENT_STATUS.PROCESSING, PAYMENT_STATUS.PENDING] },
    rail: { $ne: PAYMENT_RAIL.INTERNAL },
  });
  const candidates = allCandidates.filter((p) => new Date(p.updatedAt).getTime() < staleBeforeMs);

  const flagged = [];
  for (const payment of candidates) {
    const alreadyFlagged = await DeadLetter.findOne({
      paymentId: payment.id,
      kind: DEAD_LETTER_KIND.STALE_PENDING_PAYMENT,
      status: DEAD_LETTER_STATUS.PENDING,
    });
    if (alreadyFlagged) continue;

    if (payment.status === PAYMENT_STATUS.PROCESSING) {
      applyTransition(payment, PAYMENT_STATUS.PENDING, { note: 'Stale — no provider callback received', changedBy: null });
      await payment.save();
    }
    await createDeadLetter({
      kind: DEAD_LETTER_KIND.STALE_PENDING_PAYMENT,
      provider: payment.rail,
      paymentId: payment.id,
      payload: { providerRef: payment.providerRef, amountMinor: payment.amountMinor, currency: payment.currency },
      error: `No provider callback received within ${env.PAYMENT_STALE_PENDING_MINUTES} minutes`,
    });
    flagged.push(String(payment.id));
  }

  await recordAudit({
    actor: ctx?.actor || null,
    action: 'payment.stale_sweep',
    entityType: 'Payment',
    entityId: 'batch',
    correlationId: ctx?.correlationId || 'system',
    after: { flaggedPaymentIds: flagged },
  });
  return { flaggedPaymentIds: flagged };
}

function serializeDeadLetter(dlq) {
  return {
    id: dlq.id,
    kind: dlq.kind,
    provider: dlq.provider,
    paymentId: dlq.paymentId ? String(dlq.paymentId) : null,
    payload: dlq.payload,
    error: dlq.error,
    attempts: dlq.attempts,
    status: dlq.status,
    resolvedAt: dlq.resolvedAt,
    resolutionNote: dlq.resolutionNote,
    createdAt: dlq.createdAt,
  };
}

export async function adminListDeadLetters({ status } = {}) {
  const query = status ? { status } : {};
  const entries = await DeadLetter.find(query).sort({ createdAt: -1 }).limit(200);
  return entries.map(serializeDeadLetter);
}

/** Dead-letter / manual exception recovery (security requirements). */
export async function adminRecoverDeadLetter(dlqId, { action, note }, ctx) {
  const dlq = await DeadLetter.findById(dlqId);
  if (!dlq) throw ApiError.notFound('Dead-letter entry not found');
  if (dlq.status !== DEAD_LETTER_STATUS.PENDING) throw ApiError.conflict(`Dead-letter entry is already "${dlq.status}"`);

  if (action === 'retry') {
    if (!dlq.payload) throw ApiError.badRequest('This dead-letter entry has no payload to retry');
    const adapter = getPaymentProvider(dlq.provider);
    const { body, signature } = adapter.sign(dlq.payload);
    const result = await ingestProviderCallback(dlq.provider, body, signature);
    dlq.attempts += 1;
    if (result.outcome === 'applied') {
      dlq.status = DEAD_LETTER_STATUS.RESOLVED;
      dlq.resolvedAt = new Date();
      dlq.resolvedBy = ctx.actor.sub;
      dlq.resolutionNote = note || `Retried and applied (${result.outcome})`;
    } else {
      dlq.resolutionNote = `Retry outcome: ${result.outcome}`;
    }
    await dlq.save();
  } else if (action === 'resolve') {
    dlq.status = DEAD_LETTER_STATUS.RESOLVED;
    dlq.resolvedAt = new Date();
    dlq.resolvedBy = ctx.actor.sub;
    dlq.resolutionNote = note || 'Resolved manually';
    await dlq.save();
  } else if (action === 'discard') {
    dlq.status = DEAD_LETTER_STATUS.DISCARDED;
    dlq.resolvedAt = new Date();
    dlq.resolvedBy = ctx.actor.sub;
    dlq.resolutionNote = note || 'Discarded';
    await dlq.save();
  } else {
    throw ApiError.badRequest(`Unknown recovery action "${action}"`);
  }

  await recordAudit({
    actor: ctx.actor,
    action: 'payment.dead_letter_recovered',
    entityType: 'DeadLetter',
    entityId: dlq.id,
    correlationId: ctx.correlationId,
    after: { action, note, status: dlq.status },
  });
  return serializeDeadLetter(dlq);
}

// ---------------------------------------------------------------------------
// Integration monitoring dashboard data source: live provider config.
// ---------------------------------------------------------------------------

/** What staff saved, or the sample charge where they have not saved one yet. */
function providerCharges(provider, config) {
  const samples = SAMPLE_PROVIDER_CHARGES_MINOR[provider] || {};
  const { SSP, USD } = config.chargeMinor || {};
  return {
    chargeMinor: { SSP: SSP ?? samples.SSP ?? '0', USD: USD ?? samples.USD ?? '0' },
    chargeIsSample: { SSP: SSP == null && samples.SSP != null, USD: USD == null && samples.USD != null },
  };
}

function serializeProviderConfig(provider, config) {
  return { provider, mode: config.mode, delayMs: config.delayMs, ...providerCharges(provider, config), updatedAt: config.updatedAt };
}

export async function adminListProviderConfigs() {
  const providers = [PAYMENT_RAIL.BANK_SSIPSS, PAYMENT_RAIL.MOBILE_MONEY_MOMO, PAYMENT_RAIL.MOBILE_MONEY_MGURUSH];
  const configs = [];
  for (const provider of providers) {
    const adapter = getPaymentProvider(provider);
    const config = await adapter.getConfig();
    configs.push(serializeProviderConfig(provider, config));
  }
  return configs;
}

export async function adminSetProviderConfig(provider, { mode, delayMs, chargeMinor }, ctx) {
  if (!ALL_EXTERNAL_PROVIDER_NAMES.includes(provider)) {
    throw ApiError.badRequest(`Unknown payment provider "${provider}"`);
  }
  let config = await ProviderConfig.findOne({ provider });
  if (!config) {
    config = await ProviderConfig.create({ provider, mode, delayMs: delayMs ?? 300, chargeMinor, updatedBy: ctx.actor.sub });
  } else {
    config.mode = mode;
    if (delayMs !== undefined) config.delayMs = delayMs;
    if (chargeMinor) config.chargeMinor = { SSP: config.chargeMinor?.SSP, USD: config.chargeMinor?.USD, ...chargeMinor };
    config.updatedBy = ctx.actor.sub;
    await config.save();
  }
  await recordAudit({
    actor: ctx.actor,
    action: 'payment_provider.config_changed',
    entityType: 'ProviderConfig',
    entityId: provider,
    correlationId: ctx.correlationId,
    after: { mode, delayMs, chargeMinor },
  });
  return serializeProviderConfig(provider, config);
}

export default {
  initiatePayment,
  confirmPayment,
  getPayment,
  listPaymentsForUser,
  getReceipt,
  getOneTimeFee,
  ingestProviderCallback,
  decideComplianceReview,
  adminListPayments,
  adminGetPayment,
  adminReversePayment,
  adminRefundPayment,
  adminManuallyResolvePayment,
  sweepStalePendingPayments,
  adminListDeadLetters,
  adminRecoverDeadLetter,
  adminListProviderConfigs,
  adminSetProviderConfig,
  serializePayment,
};
