import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { Merchant } from '../../models/merchant.model.js';
import { MerchantPaymentRequest } from '../../models/merchantPaymentRequest.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import { MERCHANT_STATUS, QR_PAYMENT_REQUEST_STATUS, QR_PAYMENT_REQUEST_TTL_SECONDS } from '../../constants/merchants.js';

/**
 * QR payment requests (Module M08 — "Dynamic QR payment requests",
 * "Unique payment reference", "Merchant identification"). The QR itself
 * encodes nothing but a reference the API can resolve — all the money-
 * moving logic lives in payment.service.js's MERCHANT_PAYMENT handling, so
 * a QR code is never anything more than a convenient way to hand a
 * customer a `merchantPaymentRequestId`/`reference` pair, exactly the way a
 * USSD "pay by merchant code" entry hands it over as typed digits instead.
 */

function generateReference() {
  // "BPQ" (Beelapay Payment reQuest) + a short random alphanumeric suffix —
  // intentionally distinct in shape from a Payment's own BPY-prefixed
  // receipt number, so the two can never be confused in logs or screens.
  return `BPQ-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

async function loadActiveMerchantOr404(merchantId, ownerUserId) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  if (String(merchant.ownerUserId) !== String(ownerUserId)) {
    throw ApiError.forbidden('You do not have access to this merchant account');
  }
  return merchant;
}

export function serializePaymentRequest(request) {
  return {
    id: request.id,
    merchantId: String(request.merchantId),
    reference: request.reference,
    currency: request.currency,
    amountMinor: request.amountMinor,
    memo: request.memo,
    status: request.status,
    expiresAt: request.expiresAt,
    paymentId: request.paymentId ? String(request.paymentId) : null,
    paidAt: request.paidAt,
    createdAt: request.createdAt,
  };
}

/** Functionality items: "Dynamic QR payment requests", "Payment request generation", "Unique payment reference". `amountMinor` omitted means an "open" request — the customer enters the amount (e.g. for a USSD merchant-code payment with no fixed price). */
export async function createPaymentRequest(merchantId, { amountMinor, currency, memo }, ctx) {
  const merchant = await loadActiveMerchantOr404(merchantId, ctx.actor.sub);
  if (merchant.status !== MERCHANT_STATUS.ACTIVE) {
    throw ApiError.conflict(`Merchant account is "${merchant.status}" — only an active merchant can generate payment requests`);
  }
  assertCurrencyActive(currency);
  if (!merchant.settlementCurrencies.includes(currency)) {
    throw ApiError.conflict(`This merchant has no settlement account activated for ${currency}`);
  }
  if (amountMinor !== undefined && amountMinor !== null) {
    if (!/^\d+$/.test(String(amountMinor)) || BigInt(amountMinor) <= 0n) {
      throw ApiError.badRequest('amountMinor must be a positive integer minor-units string');
    }
  }

  const request = await MerchantPaymentRequest.create({
    merchantId: merchant.id,
    reference: generateReference(),
    currency,
    amountMinor: amountMinor !== undefined && amountMinor !== null ? String(amountMinor) : null,
    memo: memo || null,
    status: QR_PAYMENT_REQUEST_STATUS.ACTIVE,
    expiresAt: new Date(Date.now() + QR_PAYMENT_REQUEST_TTL_SECONDS * 1000),
    paymentId: null,
    paidAt: null,
    createdByUserId: ctx.actor.sub,
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.payment_request.created',
    entityType: 'MerchantPaymentRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    after: serializePaymentRequest(request),
  });

  return serializePaymentRequest(request);
}

/** Dynamic QR (functionality item). The QR payload is a small, self-describing JSON object — merchant identification (name + id) is embedded directly so a scanning app can show "Pay <business name>" without a second lookup. */
export async function getPaymentRequestQrImage(requestId, ctx) {
  const request = await MerchantPaymentRequest.findById(requestId);
  if (!request) throw ApiError.notFound('Payment request not found');
  const merchant = await loadActiveMerchantOr404(request.merchantId, ctx.actor.sub);

  const payload = {
    v: 1,
    type: 'beelapay_merchant_payment',
    merchantId: merchant.id,
    merchantName: merchant.businessName,
    reference: request.reference,
    requestId: request.id,
    currency: request.currency,
    amountMinor: request.amountMinor,
    exp: request.expiresAt,
  };
  const payloadJson = JSON.stringify(payload);
  const dataUrl = await QRCode.toDataURL(payloadJson, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
  return { payload, payloadJson, qrImageDataUrl: dataUrl };
}

export async function listPaymentRequests(merchantId, ctx, { status } = {}) {
  await loadActiveMerchantOr404(merchantId, ctx.actor.sub);
  const filter = { merchantId };
  if (status) filter.status = status;
  const requests = await MerchantPaymentRequest.find(filter);
  return requests
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(serializePaymentRequest);
}

/** Resolved by `reference` or `requestId` — a scanning customer app sends whichever the QR/merchant-code entry gave it, and USSD sends the typed reference. Intentionally unauthenticated at the lookup level (any customer must be able to resolve a QR before logging in to pay it); payment itself still requires the customer's own PIN, per payment.service.js. */
export async function resolvePaymentRequestForCustomer({ requestId, reference }) {
  const request = requestId ? await MerchantPaymentRequest.findById(requestId) : await MerchantPaymentRequest.findOne({ reference });
  if (!request) throw ApiError.notFound('Payment request not found');

  if (request.status === QR_PAYMENT_REQUEST_STATUS.ACTIVE && new Date(request.expiresAt) < new Date()) {
    request.status = QR_PAYMENT_REQUEST_STATUS.EXPIRED;
    await request.save();
  }

  const merchant = await Merchant.findById(request.merchantId);
  return {
    ...serializePaymentRequest(request),
    merchantName: merchant ? merchant.businessName : null,
    payable: request.status === QR_PAYMENT_REQUEST_STATUS.ACTIVE,
  };
}

export async function cancelPaymentRequest(requestId, ctx) {
  const request = await MerchantPaymentRequest.findById(requestId);
  if (!request) throw ApiError.notFound('Payment request not found');
  await loadActiveMerchantOr404(request.merchantId, ctx.actor.sub);
  if (request.status !== QR_PAYMENT_REQUEST_STATUS.ACTIVE) {
    throw ApiError.conflict(`Payment request is "${request.status}" and cannot be cancelled`);
  }
  request.status = QR_PAYMENT_REQUEST_STATUS.CANCELLED;
  await request.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.payment_request.cancelled',
    entityType: 'MerchantPaymentRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
  });
  return serializePaymentRequest(request);
}

export default {
  createPaymentRequest,
  getPaymentRequestQrImage,
  listPaymentRequests,
  resolvePaymentRequestForCustomer,
  cancelPaymentRequest,
  serializePaymentRequest,
};
