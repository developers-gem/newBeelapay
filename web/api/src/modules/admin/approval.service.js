import { ApprovalRequest } from '../../models/approvalRequest.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { APPROVAL_TYPE, APPROVAL_STATUS } from '../../constants/approvals.js';
import * as ledgerAdminService from './ledgerAdmin.service.js';
import * as paymentService from '../payments/payment.service.js';
import { PAYMENT_STATUS } from '../../constants/payments.js';
import { WALLET_STATUS, WALLET_FROZEN_BY } from '../../constants/finance.js';

/**
 * Maker-checker core (Module M10 Access Control). One generic model
 * (ApprovalRequest) and one generic decide/execute path for every
 * sensitive financial operation, rather than a bespoke two-step flow per
 * operation type — see constants/approvals.js for which operations are in
 * scope and why.
 *
 * Each registered type has two functions:
 *  - precheck(entityId, ctx): a read-only sanity check run at request-
 *    creation time, so an obviously-invalid request (e.g. reversing a
 *    payment that was never settled) is rejected immediately rather than
 *    only discovered when an approver tries to act on it. Prechecks never
 *    mutate anything.
 *  - execute(entityId, payload, ctx): the actual, already-existing admin
 *    service function that performs the operation — the exact same
 *    function a direct (pre-M10) admin call used to invoke synchronously.
 *    Nothing about *how* the operation is carried out changes; only *when*
 *    — now strictly after a second, different person has approved it.
 *
 * MERCHANT_REFUND_REQUEST_APPROVAL is registered by refundRequest.service.js
 * itself (via registerExecutor/registerPrecheck below) rather than
 * statically imported here, to avoid a circular import — refundRequest.service.js
 * also needs to *call into* this module to create a request.
 */

const registry = new Map();

function register(type, { precheck, execute }) {
  registry.set(type, { precheck, execute });
}

export function registerPrecheck(type, precheck) {
  const entry = registry.get(type) || {};
  registry.set(type, { ...entry, precheck });
}

export function registerExecutor(type, execute) {
  const entry = registry.get(type) || {};
  registry.set(type, { ...entry, execute });
}

register(APPROVAL_TYPE.LEDGER_TRANSACTION_REVERSAL, {
  precheck: async (entityId) => {
    await ledgerAdminService.getTransaction(entityId); // throws 404 if it doesn't exist
  },
  execute: async (entityId, payload, ctx) => {
    const { transaction } = await ledgerAdminService.getTransaction(entityId);
    const result = await ledgerAdminService.adminReverseTransaction({ transactionId: entityId, reason: payload.reason }, ctx);
    if (transaction.metadata?.paymentId) {
      await paymentService.markReversedFromLedger(transaction.metadata.paymentId, entityId, { reason: payload.reason }, ctx);
    }
    return result;
  },
});

register(APPROVAL_TYPE.PAYMENT_REVERSAL, {
  precheck: async (entityId) => {
    const payment = await paymentService.adminGetPayment(entityId);
    if (payment.status !== PAYMENT_STATUS.SETTLED) {
      throw ApiError.conflict(`Payment is "${payment.status}" — only a settled payment can be reversed`);
    }
  },
  execute: (entityId, payload, ctx) => paymentService.adminReversePayment(entityId, payload, ctx),
});

register(APPROVAL_TYPE.PAYMENT_REFUND, {
  precheck: async (entityId) => {
    const payment = await paymentService.adminGetPayment(entityId);
    if (payment.status !== PAYMENT_STATUS.SETTLED) {
      throw ApiError.conflict(`Payment is "${payment.status}" — only a settled payment can be refunded`);
    }
  },
  execute: (entityId, payload, ctx) => paymentService.adminRefundPayment(entityId, payload, ctx),
});

register(APPROVAL_TYPE.WALLET_FREEZE, {
  precheck: async (entityId) => {
    const { wallet } = await ledgerAdminService.inspectWallet(entityId);
    // A wallet the customer froze themselves can still be put under an admin freeze.
    const customerFrozen = wallet.status === WALLET_STATUS.FROZEN && wallet.frozenBy === WALLET_FROZEN_BY.CUSTOMER;
    if (wallet.status !== WALLET_STATUS.ACTIVE && !customerFrozen) {
      throw ApiError.conflict(`Wallet is "${wallet.status}" — only an active wallet can be frozen`);
    }
  },
  execute: (entityId, payload, ctx) => ledgerAdminService.adminFreezeWallet(entityId, payload, ctx),
});

register(APPROVAL_TYPE.WALLET_UNFREEZE, {
  precheck: async (entityId) => {
    const { wallet } = await ledgerAdminService.inspectWallet(entityId);
    if (wallet.status !== WALLET_STATUS.FROZEN) {
      throw ApiError.conflict(`Wallet is "${wallet.status}" — only a frozen wallet can be unfrozen`);
    }
  },
  execute: (entityId, payload, ctx) => ledgerAdminService.adminUnfreezeWallet(entityId, payload, ctx),
});

const ENTITY_TYPE_BY_APPROVAL_TYPE = {
  [APPROVAL_TYPE.LEDGER_TRANSACTION_REVERSAL]: 'Transaction',
  [APPROVAL_TYPE.PAYMENT_REVERSAL]: 'Payment',
  [APPROVAL_TYPE.PAYMENT_REFUND]: 'Payment',
  [APPROVAL_TYPE.WALLET_FREEZE]: 'Wallet',
  [APPROVAL_TYPE.WALLET_UNFREEZE]: 'Wallet',
  [APPROVAL_TYPE.MERCHANT_REFUND_REQUEST_APPROVAL]: 'MerchantRefundRequest',
};

export function serializeApprovalRequest(request) {
  return {
    id: request.id,
    type: request.type,
    entityType: request.entityType,
    entityId: request.entityId,
    payload: request.payload,
    reason: request.reason,
    status: request.status,
    requestedByUserId: String(request.requestedByUserId),
    requestedByRoles: request.requestedByRoles,
    correlationId: request.correlationId,
    decidedByUserId: request.decidedByUserId ? String(request.decidedByUserId) : null,
    decidedByRoles: request.decidedByRoles,
    decisionReason: request.decisionReason,
    decidedAt: request.decidedAt,
    resultSummary: request.resultSummary,
    lastExecutionError: request.lastExecutionError,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

/** Creates a pending ApprovalRequest ("the maker's" step). Never executes the operation itself. */
export async function createApprovalRequest({ type, entityId, payload = {}, reason }, ctx) {
  const entry = registry.get(type);
  if (!entry) throw ApiError.badRequest(`Unknown approval type "${type}"`);
  if (!reason || !reason.trim()) throw ApiError.badRequest('A reason is required to request a sensitive financial operation');

  if (entry.precheck) await entry.precheck(entityId, ctx);

  const request = await ApprovalRequest.create({
    type,
    entityType: ENTITY_TYPE_BY_APPROVAL_TYPE[type],
    entityId: String(entityId),
    payload,
    reason,
    status: APPROVAL_STATUS.PENDING,
    requestedByUserId: ctx.actor.sub,
    requestedByRoles: ctx.actor.roles || [],
    requestedIp: ctx.ipAddress || null,
    correlationId: ctx.correlationId,
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'admin.approval.requested',
    entityType: 'ApprovalRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    after: { type, entityType: request.entityType, entityId: request.entityId, reason },
    ipAddress: ctx.ipAddress,
  });

  return serializeApprovalRequest(request);
}

export async function listApprovalRequests({ status, type } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  const requests = await ApprovalRequest.find(filter);
  return requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(serializeApprovalRequest);
}

export async function getApprovalRequest(id) {
  const request = await ApprovalRequest.findById(id);
  if (!request) throw ApiError.notFound('Approval request not found');
  return serializeApprovalRequest(request);
}

/**
 * "The checker's" step. `decision` is 'approve' or 'reject'. The
 * non-negotiable rule, enforced here regardless of which role(s) the
 * caller holds: the person who approves/rejects a request can never be
 * the same person who filed it.
 */
export async function decideApprovalRequest(id, { decision, reason }, ctx) {
  const request = await ApprovalRequest.findById(id);
  if (!request) throw ApiError.notFound('Approval request not found');
  if (request.status !== APPROVAL_STATUS.PENDING) {
    throw ApiError.conflict(`Approval request is already "${request.status}"`);
  }
  if (String(request.requestedByUserId) === String(ctx.actor.sub)) {
    throw ApiError.forbidden('You cannot approve or reject your own request — maker and checker must be different people');
  }
  if (!['approve', 'reject'].includes(decision)) {
    throw ApiError.badRequest(`Unknown decision "${decision}"`);
  }

  if (decision === 'reject') {
    request.status = APPROVAL_STATUS.REJECTED;
    request.decidedByUserId = ctx.actor.sub;
    request.decidedByRoles = ctx.actor.roles || [];
    request.decidedIp = ctx.ipAddress || null;
    request.decisionReason = reason || null;
    request.decidedAt = new Date();
    await request.save();

    await recordAudit({
      actor: ctx.actor,
      action: 'admin.approval.rejected',
      entityType: 'ApprovalRequest',
      entityId: request.id,
      correlationId: ctx.correlationId,
      after: { reason },
      ipAddress: ctx.ipAddress,
      approval: { approvalRequestId: request.id, decision: 'rejected', decidedByUserId: String(ctx.actor.sub), decidedAt: request.decidedAt },
    });
    return serializeApprovalRequest(request);
  }

  // decision === 'approve': execute the underlying operation first. If it
  // throws, the request is left pending (not silently marked approved) so
  // it can be corrected/retried or rejected — but the error is recorded for
  // visibility.
  const entry = registry.get(request.type);
  if (!entry) throw ApiError.badRequest(`Unknown approval type "${request.type}"`);

  let result;
  try {
    result = await entry.execute(request.entityId, request.payload, ctx);
  } catch (err) {
    request.lastExecutionError = err.message || String(err);
    await request.save();
    throw err;
  }

  request.status = APPROVAL_STATUS.APPROVED;
  request.decidedByUserId = ctx.actor.sub;
  request.decidedByRoles = ctx.actor.roles || [];
  request.decidedIp = ctx.ipAddress || null;
  request.decisionReason = reason || null;
  request.decidedAt = new Date();
  request.resultSummary = result;
  request.lastExecutionError = null;
  await request.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'admin.approval.approved',
    entityType: 'ApprovalRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    after: { reason, result },
    ipAddress: ctx.ipAddress,
    approval: { approvalRequestId: request.id, decision: 'approved', decidedByUserId: String(ctx.actor.sub), decidedAt: request.decidedAt },
  });

  return serializeApprovalRequest(request);
}

/** The maker (or admin/super_admin) can withdraw their own still-pending request. */
export async function cancelApprovalRequest(id, ctx) {
  const request = await ApprovalRequest.findById(id);
  if (!request) throw ApiError.notFound('Approval request not found');
  if (request.status !== APPROVAL_STATUS.PENDING) {
    throw ApiError.conflict(`Approval request is already "${request.status}"`);
  }
  const isOwner = String(request.requestedByUserId) === String(ctx.actor.sub);
  const isAdmin = (ctx.actor.roles || []).some((r) => r === 'admin' || r === 'super_admin');
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('Only the requester (or an administrator) can cancel this request');
  }
  request.status = APPROVAL_STATUS.CANCELLED;
  request.decidedByUserId = ctx.actor.sub;
  request.decidedByRoles = ctx.actor.roles || [];
  request.decidedAt = new Date();
  await request.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'admin.approval.cancelled',
    entityType: 'ApprovalRequest',
    entityId: request.id,
    correlationId: ctx.correlationId,
    ipAddress: ctx.ipAddress,
  });
  return serializeApprovalRequest(request);
}

export default {
  registerPrecheck,
  registerExecutor,
  createApprovalRequest,
  listApprovalRequests,
  getApprovalRequest,
  decideApprovalRequest,
  cancelApprovalRequest,
  serializeApprovalRequest,
};
