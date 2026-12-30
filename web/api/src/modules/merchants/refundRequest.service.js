import { Merchant } from '../../models/merchant.model.js';
import { Payment } from '../../models/payment.model.js';
import { MerchantRefundRequest } from '../../models/merchantRefundRequest.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { REFUND_REQUEST_STATUS } from '../../constants/merchants.js';
import { PAYMENT_STATUS, PAYMENT_TYPE } from '../../constants/payments.js';
import { APPROVAL_TYPE } from '../../constants/approvals.js';
import * as paymentService from '../payments/payment.service.js';
import * as approvalService from '../admin/approval.service.js';

/**
 * Merchant-initiated refund request workflow (Module M08 — "Refund request
 * workflow"). A merchant can never refund a customer directly (the
 * non-negotiable "all financial movements pass through the approved ledger
 * posting workflow" applies here exactly as it does to every other money
 * movement in this codebase) — it only files a request; a
 * finance_operator/admin/super_admin reviews it and endorses it, which (as
 * of Module M10) itself only creates a maker-checker ApprovalRequest rather
 * than moving money immediately — a finance_approver/admin/super_admin
 * (who must be a *different* person) must separately approve that request
 * before the actual refund executes, through the exact same
 * `adminRefundPayment` M07 already exposes. Rejecting a request never moves
 * money, so it stays a single-step decision — only "approve" goes through
 * the extra maker-checker hop.
 */

approvalService.registerPrecheck(APPROVAL_TYPE.MERCHANT_REFUND_REQUEST_APPROVAL, async (entityId) => {
  const request = await MerchantRefundRequest.findById(entityId);
  if (!request) throw ApiError.notFound('Refund request not found');
  if (request.status !== REFUND_REQUEST_STATUS.PENDING_APPROVAL) {
    throw ApiError.conflict(`Refund request is "${request.status}", not awaiting a finance-approver decision`);
  }
});

approvalService.registerExecutor(APPROVAL_TYPE.MERCHANT_REFUND_REQUEST_APPROVAL, async (entityId, _payload, ctx) => {
  const request = await MerchantRefundRequest.findById(entityId);
  if (!request) throw ApiError.notFound('Refund request not found');
  const payment = await paymentService.adminRefundPayment(request.paymentId, { amountMinor: request.amountMinor, reason: request.decisionNote || request.reason }, ctx);
  request.status = REFUND_REQUEST_STATUS.APPROVED;
  await request.save();
  return { refundRequestId: request.id, payment };
});

async function loadOwnedMerchantOr404(merchantId, ownerUserId) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) throw ApiError.notFound('Merchant not found');
  if (String(merchant.ownerUserId) !== String(ownerUserId)) {
    throw ApiError.forbidden('You do not have access to this merchant account');
  }
  return merchant;
}

export function serializeRefundRequest(request) {
  return {
    id: request.id,
    merchantId: String(request.merchantId),
    paymentId: String(request.paymentId),
    amountMinor: request.amountMinor,
    reason: request.reason,
    status: request.status,
    decidedAt: request.decidedAt,
    decisionNote: request.decisionNote,
    createdAt: request.createdAt,
  };
}

export async function requestRefund(merchantId, { paymentId, amountMinor, reason }, ctx) {
  await loadOwnedMerchantOr404(merchantId, ctx.actor.sub);

  const payment = await Payment.findById(paymentId);
  if (!payment) throw ApiError.notFound('Payment not found');
  if (String(payment.merchantId) !== String(merchantId) || payment.type !== PAYMENT_TYPE.MERCHANT_PAYMENT) {
    throw ApiError.forbidden('This payment was not made to this merchant');
  }
  if (payment.status !== PAYMENT_STATUS.SETTLED) {
    throw ApiError.conflict(`Payment is "${payment.status}" — only a settled payment can be refunded`);
  }
  if (!/^\d+$/.test(String(amountMinor)) || BigInt(amountMinor) <= 0n || BigInt(amountMinor) > BigInt(payment.amountMinor)) {
    throw ApiError.badRequest('amountMinor must be a positive integer not exceeding the original payment amount');
  }

  const request = await MerchantRefundRequest.create({
    merchantId,
    paymentId,
    amountMinor: String(amountMinor),
    reason,
    status: REFUND_REQUEST_STATUS.PENDING,
    decidedAt: null,
    decidedBy: null,
    decisionNote: null,
    requestedByUserId: ctx.actor.sub,
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.refund_request.created',
    entityType: 'MerchantRefundRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    after: serializeRefundRequest(request),
  });
  return serializeRefundRequest(request);
}

export async function listRefundRequests(merchantId, ctx) {
  await loadOwnedMerchantOr404(merchantId, ctx.actor.sub);
  const requests = await MerchantRefundRequest.find({ merchantId });
  return requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(serializeRefundRequest);
}

export async function adminListRefundRequests({ status } = {}) {
  const filter = {};
  if (status) filter.status = status;
  const requests = await MerchantRefundRequest.find(filter);
  return requests.map(serializeRefundRequest);
}

export async function adminDecideRefundRequest(requestId, { decision, note }, ctx) {
  const request = await MerchantRefundRequest.findById(requestId);
  if (!request) throw ApiError.notFound('Refund request not found');
  if (request.status !== REFUND_REQUEST_STATUS.PENDING) {
    throw ApiError.conflict(`Refund request is "${request.status}" and already decided`);
  }

  if (decision === 'approve') {
    // Rejecting never moves money, so it stays a single-step decision —
    // only "approve" files a maker-checker ApprovalRequest (Module M10).
    // The actual refund does not execute here; it executes only once a
    // *different* finance_approver/admin/super_admin decides that request.
    request.status = REFUND_REQUEST_STATUS.PENDING_APPROVAL;
    request.decisionNote = note || null;
    await request.save();

    const approval = await approvalService.createApprovalRequest(
      {
        type: APPROVAL_TYPE.MERCHANT_REFUND_REQUEST_APPROVAL,
        entityId: request.id,
        payload: {},
        reason: note || request.reason,
      },
      ctx,
    );

    await recordAudit({
      actor: ctx.actor,
      action: 'merchant.refund_request.endorsed',
      entityType: 'MerchantRefundRequest',
      entityId: request.id,
      correlationId: ctx.correlationId,
      after: { status: request.status, approvalRequestId: approval.id, note },
      ipAddress: ctx.ipAddress,
    });
    return { ...serializeRefundRequest(request), approvalRequestId: approval.id };
  }

  if (decision !== 'reject') {
    throw ApiError.badRequest(`Unknown decision "${decision}"`);
  }

  request.status = REFUND_REQUEST_STATUS.REJECTED;
  request.decidedAt = new Date();
  request.decidedBy = ctx.actor.sub;
  request.decisionNote = note || null;
  await request.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'merchant.refund_request.decided',
    entityType: 'MerchantRefundRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    after: { status: request.status, note },
    ipAddress: ctx.ipAddress,
  });
  return serializeRefundRequest(request);
}

export default {
  requestRefund,
  listRefundRequests,
  adminListRefundRequests,
  adminDecideRefundRequest,
  serializeRefundRequest,
};
