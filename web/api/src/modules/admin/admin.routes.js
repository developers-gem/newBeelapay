import { Router } from 'express';
import { z } from 'zod';
import {
  platformSettingsRequestSchema,
  kycDecisionRequestSchema,
  accountStatusRequestSchema,
  freezeWalletRequestSchema,
  complianceDecisionRequestSchema,
  reversePaymentRequestSchema,
  refundPaymentRequestSchema,
  manualResolvePaymentRequestSchema,
  deadLetterRecoveryRequestSchema,
  providerConfigRequestSchema,
  paymentListQuerySchema,
  merchantKybDecisionRequestSchema,
  merchantStatusRequestSchema,
  refundRequestDecisionSchema,
  enquiryListQuerySchema,
  enquiryUpdateSchema,
  cardListQuerySchema,
  adminCardStatusRequestSchema,
  cardTestPurchaseRequestSchema,
  userListQuerySchema,
  activityQuerySchema,
  staffCreateRequestSchema,
  staffRolesRequestSchema,
} from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import {
  KYC_REVIEWER_ROLES,
  MERCHANT_REVIEWER_ROLES,
  ACCOUNT_STATUS_MANAGER_ROLES,
  LEDGER_VIEWER_ROLES,
  FINANCE_OPERATOR_ROLES,
  FINANCE_APPROVER_ROLES,
  AUDIT_VIEWER_ROLES,
  STAFF_MANAGER_ROLES,
} from '../../constants/roles.js';
import { APPROVAL_TYPE } from '../../constants/approvals.js';
import * as kycService from '../kyc/kyc.service.js';
import * as adminService from './admin.service.js';
import * as ledgerAdminService from './ledgerAdmin.service.js';
import * as approvalService from './approval.service.js';
import * as paymentService from '../payments/payment.service.js';
import * as merchantService from '../merchants/merchant.service.js';
import * as refundRequestService from '../merchants/refundRequest.service.js';
import * as smsAdminService from '../../services/sms/smsAdmin.service.js';
import * as ussdAdminService from '../ussd/ussdAdmin.service.js';
import * as customerAdminService from './customerAdmin.service.js';
import * as staffService from './staff.service.js';
import * as cardService from '../cards/card.service.js';
import { simulatePurchase } from '../cards/cardPurchase.service.js';
import * as settingsService from '../settings/settings.service.js';
import * as enquiryService from '../enquiries/enquiry.service.js';
import * as reconciliationService from '../reconciliation/reconciliation.service.js';

function ctxFrom(req) {
  return { actor: req.user, correlationId: req.correlationId, ipAddress: req.ip };
}

const reverseRequestSchema = z.object({ reason: z.string().trim().min(1).max(200).optional() });
const historyQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.coerce.number().int().positive().optional(),
});

// Mounted at /api/v1/admin in app.js — every route requires authentication
// plus the role(s) named at that route (brief: RBAC + the 10-role matrix).
export const adminRouter = Router();
adminRouter.use(requireAuth);

// ---------------------------------------------------------------------------
// Module M10: Admin Operations Platform dashboard + customer management
// ---------------------------------------------------------------------------

adminRouter.get('/dashboard', requireRole(...LEDGER_VIEWER_ROLES, ...ACCOUNT_STATUS_MANAGER_ROLES), async (req, res, next) => {
  try {
    const metrics = await customerAdminService.getDashboardMetrics();
    res.status(200).json(metrics);
  } catch (err) {
    next(err);
  }
});

adminRouter.get(
  '/customers',
  requireRole(...LEDGER_VIEWER_ROLES, ...ACCOUNT_STATUS_MANAGER_ROLES),
  validate(userListQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      res.status(200).json(await customerAdminService.searchCustomers(req.query, req.user.roles));
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/customers/:userId', requireRole(...LEDGER_VIEWER_ROLES, ...ACCOUNT_STATUS_MANAGER_ROLES), async (req, res, next) => {
  try {
    const profile = await customerAdminService.getCustomerProfile(req.params.userId, req.user.roles);
    res.status(200).json(profile);
  } catch (err) {
    next(err);
  }
});

// Restricted — KYC_REVIEWER_ROLES only (brief: "Review customer documents
// with restricted access"), narrower than the general customer-profile
// read above. Listing is scoped here; the actual document bytes are only
// ever served through the existing, already-reviewer-gated
// GET /kyc/documents/:id/access-token + signed-URL flow (kyc.service.js's
// createDocumentAccessToken), not duplicated.
adminRouter.get('/customers/:userId/documents', requireRole(...KYC_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const documents = await customerAdminService.listCustomerDocuments(req.params.userId);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
});

adminRouter.get(
  '/customers/:userId/audit-history',
  requireRole(...LEDGER_VIEWER_ROLES, ...ACCOUNT_STATUS_MANAGER_ROLES),
  validate(historyQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const events = await customerAdminService.getCustomerAuditHistory(req.params.userId, req.query, req.user.roles);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  },
);

// System-wide audit log (brief: "Audit logs" admin screen) — distinct from
// a single customer's own audit history above.
adminRouter.get(
  '/audit-events',
  requireRole(...AUDIT_VIEWER_ROLES),
  validate(activityQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      res.status(200).json(await customerAdminService.listAuditEvents(req.query, req.user.roles));
    } catch (err) {
      next(err);
    }
  },
);

// Staff accounts and their roles: super admins only.
const staffRoute = (status, handler) => async (req, res, next) => {
  try {
    res.status(status).json(await handler(req));
  } catch (err) {
    next(err);
  }
};
adminRouter.use('/staff', requireRole(...STAFF_MANAGER_ROLES));
adminRouter.get('/staff', staffRoute(200, async () => ({ staff: await staffService.listStaff() })));
adminRouter.post('/staff', validate(staffCreateRequestSchema), staffRoute(201, (req) => staffService.createStaff(req.body, ctxFrom(req))));
adminRouter.put(
  '/staff/:userId/roles',
  validate(staffRolesRequestSchema),
  staffRoute(200, (req) => staffService.setStaffRoles(req.params.userId, req.body.roles, ctxFrom(req))),
);
adminRouter.post('/staff/:userId/password', staffRoute(200, (req) => staffService.resetStaffPassword(req.params.userId, ctxFrom(req))));

// Messages from the public website's contact form.
adminRouter.get(
  '/enquiries',
  requireRole(...ACCOUNT_STATUS_MANAGER_ROLES),
  validate(enquiryListQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      res.status(200).json({ enquiries: await enquiryService.listEnquiries(req.query) });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.patch(
  '/enquiries/:id',
  requireRole(...ACCOUNT_STATUS_MANAGER_ROLES),
  validate(enquiryUpdateSchema),
  async (req, res, next) => {
    try {
      res.status(200).json(await enquiryService.setEnquiryStatus(req.params.id, req.body.status, ctxFrom(req)));
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/kyc/cases', requireRole(...KYC_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const cases = await kycService.listCasesForReview(req.query.status);
    res.status(200).json({ cases });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/kyc/cases/:userId/decision',
  requireRole(...KYC_REVIEWER_ROLES),
  validate(kycDecisionRequestSchema),
  async (req, res, next) => {
    try {
      const result = await kycService.decideKycCase(
        {
          userId: req.params.userId,
          decidedBy: req.user.sub,
          status: req.body.status,
          note: req.body.note,
        },
        { correlationId: req.correlationId },
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/users/:userId/status',
  requireRole(...ACCOUNT_STATUS_MANAGER_ROLES),
  validate(accountStatusRequestSchema),
  async (req, res, next) => {
    try {
      const result = await adminService.changeAccountStatus(
        {
          userId: req.params.userId,
          status: req.body.status,
          reason: req.body.reason,
          actorId: req.user.sub,
          actorRoles: req.user.roles,
        },
        { correlationId: req.correlationId },
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Financial account + ledger inspection (read-only) and controlled
// financial operations (reversal, freeze override) — Modules M04/M05 admin
// surface. LEDGER_VIEWER_ROLES get read access; FINANCE_OPERATOR_ROLES get
// the controlled write operations.
// ---------------------------------------------------------------------------

adminRouter.get('/ledger/wallets/:walletId', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const result = await ledgerAdminService.inspectWallet(req.params.walletId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/ledger/accounts/:code', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const account = await ledgerAdminService.inspectAccountByCode(decodeURIComponent(req.params.code));
    res.status(200).json(account);
  } catch (err) {
    next(err);
  }
});

adminRouter.get(
  '/ledger/accounts/:code/history',
  requireRole(...LEDGER_VIEWER_ROLES),
  validate(historyQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const history = await ledgerAdminService.getAccountHistory(decodeURIComponent(req.params.code), req.query);
      res.status(200).json({ entries: history });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/ledger/transactions/:id', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const result = await ledgerAdminService.getTransaction(req.params.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/ledger/wallets/:walletId/reconcile', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const report = await ledgerAdminService.reconcileWallet(req.params.walletId);
    res.status(200).json(report);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Module M10 — maker-checker: these 5 operations move or lock a customer's
// own money and so may never be applied by one person acting alone (brief:
// "No administrator should be able to silently alter posted ledger
// records"). A FINANCE_OPERATOR_ROLES caller here never executes the
// operation directly any more — they only file a pending ApprovalRequest
// (see approval.service.js), returned as 202 Accepted. A *different*
// FINANCE_APPROVER_ROLES caller must separately decide it via
// POST /admin/approvals/:id/decision before anything actually happens.
// ---------------------------------------------------------------------------

adminRouter.post(
  '/ledger/transactions/:id/reverse',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(reverseRequestSchema),
  async (req, res, next) => {
    try {
      const result = await approvalService.createApprovalRequest(
        {
          type: APPROVAL_TYPE.LEDGER_TRANSACTION_REVERSAL,
          entityId: req.params.id,
          payload: { reason: req.body.reason || 'Admin-initiated reversal' },
          reason: req.body.reason || 'Admin-initiated reversal',
        },
        ctxFrom(req),
      );
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/wallets/:walletId/freeze',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(freezeWalletRequestSchema),
  async (req, res, next) => {
    try {
      const result = await approvalService.createApprovalRequest(
        {
          type: APPROVAL_TYPE.WALLET_FREEZE,
          entityId: req.params.walletId,
          payload: { reason: req.body.reason },
          reason: req.body.reason,
        },
        ctxFrom(req),
      );
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/wallets/:walletId/unfreeze',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(z.object({ reason: z.string().trim().min(1).max(200) })),
  async (req, res, next) => {
    try {
      const result = await approvalService.createApprovalRequest(
        {
          type: APPROVAL_TYPE.WALLET_UNFREEZE,
          entityId: req.params.walletId,
          payload: { reason: req.body.reason },
          reason: req.body.reason,
        },
        ctxFrom(req),
      );
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Approval queue (maker-checker) — list/inspect pending and decided
// requests, and decide (approve/reject) or cancel one.
// ---------------------------------------------------------------------------

adminRouter.get(
  '/approvals',
  requireRole(...LEDGER_VIEWER_ROLES),
  validate(z.object({ status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(), type: z.string().optional() }), 'query'),
  async (req, res, next) => {
    try {
      const requests = await approvalService.listApprovalRequests(req.query);
      res.status(200).json({ requests });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/approvals/:id', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const request = await approvalService.getApprovalRequest(req.params.id);
    res.status(200).json(request);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/approvals/:id/decision',
  requireRole(...FINANCE_APPROVER_ROLES),
  validate(z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().max(500).optional() })),
  async (req, res, next) => {
    try {
      const request = await approvalService.decideApprovalRequest(req.params.id, req.body, ctxFrom(req));
      res.status(200).json(request);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post('/approvals/:id/cancel', requireRole(...FINANCE_OPERATOR_ROLES, ...FINANCE_APPROVER_ROLES), async (req, res, next) => {
  try {
    const request = await approvalService.cancelApprovalRequest(req.params.id, ctxFrom(req));
    res.status(200).json(request);
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Payment Orchestration (M07) admin surface: compliance review decisions,
// reversal/refund, manual exception recovery, dead-letter handling, and the
// live provider-simulation config the integration monitoring dashboard
// reads/writes.
// ---------------------------------------------------------------------------

adminRouter.get(
  '/payments',
  requireRole(...LEDGER_VIEWER_ROLES),
  validate(paymentListQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const payments = await paymentService.adminListPayments(req.query);
      res.status(200).json({ payments });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/payments/:id', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const payment = await paymentService.adminGetPayment(req.params.id);
    res.status(200).json(payment);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/payments/:id/compliance-decision',
  requireRole(...KYC_REVIEWER_ROLES),
  validate(complianceDecisionRequestSchema),
  async (req, res, next) => {
    try {
      const payment = await paymentService.decideComplianceReview(req.params.id, req.body, {
        actor: req.user,
        correlationId: req.correlationId,
      });
      res.status(200).json(payment);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/payments/:id/reverse',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(reversePaymentRequestSchema),
  async (req, res, next) => {
    try {
      const result = await approvalService.createApprovalRequest(
        {
          type: APPROVAL_TYPE.PAYMENT_REVERSAL,
          entityId: req.params.id,
          payload: { reason: req.body.reason },
          reason: req.body.reason,
        },
        ctxFrom(req),
      );
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/payments/:id/refund',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(refundPaymentRequestSchema),
  async (req, res, next) => {
    try {
      const result = await approvalService.createApprovalRequest(
        {
          type: APPROVAL_TYPE.PAYMENT_REFUND,
          entityId: req.params.id,
          payload: { amountMinor: req.body.amountMinor, reason: req.body.reason },
          reason: req.body.reason,
        },
        ctxFrom(req),
      );
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/payments/:id/manual-resolve',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(manualResolvePaymentRequestSchema),
  async (req, res, next) => {
    try {
      const payment = await paymentService.adminManuallyResolvePayment(req.params.id, req.body, {
        actor: req.user,
        correlationId: req.correlationId,
      });
      res.status(200).json(payment);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post('/payments/sweep-stale', requireRole(...FINANCE_OPERATOR_ROLES), async (req, res, next) => {
  try {
    const result = await paymentService.sweepStalePendingPayments({ actor: req.user, correlationId: req.correlationId });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminRouter.get(
  '/dead-letters',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(z.object({ status: z.enum(['pending', 'resolved', 'discarded']).optional() }), 'query'),
  async (req, res, next) => {
    try {
      const entries = await paymentService.adminListDeadLetters(req.query);
      res.status(200).json({ entries });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/dead-letters/:id/recover',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(deadLetterRecoveryRequestSchema),
  async (req, res, next) => {
    try {
      const entry = await paymentService.adminRecoverDeadLetter(req.params.id, req.body, {
        actor: req.user,
        correlationId: req.correlationId,
      });
      res.status(200).json(entry);
    } catch (err) {
      next(err);
    }
  },
);

// BeelaPay Cards. Freezing is open to support staff too: a customer reporting a lost card should not have to wait.
adminRouter.get('/cards', requireRole(...LEDGER_VIEWER_ROLES, ...ACCOUNT_STATUS_MANAGER_ROLES), validate(cardListQuerySchema, 'query'), async (req, res, next) => {
  try {
    res.status(200).json({ cards: await cardService.adminListCards(req.query) });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/cards/:id/status', requireRole(...ACCOUNT_STATUS_MANAGER_ROLES), validate(adminCardStatusRequestSchema), async (req, res, next) => {
  try {
    res.status(200).json(await cardService.adminSetCardStatus(req.params.id, req.body, ctxFrom(req)));
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/cards/:id/test-purchase', requireRole(...FINANCE_OPERATOR_ROLES), validate(cardTestPurchaseRequestSchema), async (req, res, next) => {
  try {
    res.status(200).json(await simulatePurchase(req.params.id, req.body, ctxFrom(req)));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/settings', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    res.status(200).json(await settingsService.getSettings());
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/settings', requireRole(...FINANCE_OPERATOR_ROLES), validate(platformSettingsRequestSchema), async (req, res, next) => {
  try {
    res.status(200).json(await settingsService.updateSettings(req.body, { actor: req.user, correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/payment-providers', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const configs = await paymentService.adminListProviderConfigs();
    res.status(200).json({ providers: configs });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/payment-providers/:provider',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(providerConfigRequestSchema),
  async (req, res, next) => {
    try {
      const config = await paymentService.adminSetProviderConfig(req.params.provider, req.body, {
        actor: req.user,
        correlationId: req.correlationId,
      });
      res.status(200).json(config);
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// M08: Merchant approval workflow + refund requests
// ---------------------------------------------------------------------------

const merchantListQuerySchema = z.object({
  status: z.enum(['pending_approval', 'active', 'suspended', 'rejected', 'closed']).optional(),
  kybStatus: z.enum(['not_submitted', 'submitted', 'under_review', 'additional_info_required', 'approved', 'rejected']).optional(),
});

adminRouter.get('/merchants', requireRole(...MERCHANT_REVIEWER_ROLES), validate(merchantListQuerySchema, 'query'), async (req, res, next) => {
  try {
    const merchants = await merchantService.adminListMerchants(req.query);
    res.status(200).json({ merchants });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/merchants/:id', requireRole(...MERCHANT_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const merchant = await merchantService.adminGetMerchant(req.params.id);
    res.status(200).json(merchant);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/merchants/:id/kyb-decision',
  requireRole(...MERCHANT_REVIEWER_ROLES),
  validate(merchantKybDecisionRequestSchema),
  async (req, res, next) => {
    try {
      const merchant = await merchantService.decideKyb(req.params.id, req.body, ctxFrom(req));
      res.status(200).json(merchant);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/merchants/:id/status',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(merchantStatusRequestSchema),
  async (req, res, next) => {
    try {
      const merchant = await merchantService.adminSetMerchantStatus(req.params.id, req.body, { actor: req.user, correlationId: req.correlationId });
      res.status(200).json(merchant);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/merchants/:id/transactions', requireRole(...MERCHANT_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const transactions = await merchantService.adminListTransactions(req.params.id, req.query);
    res.status(200).json({ transactions });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/merchants/:id/settlements', requireRole(...MERCHANT_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const settlements = await merchantService.adminListSettlements(req.params.id);
    res.status(200).json({ settlements });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/merchants/:id/balance', requireRole(...MERCHANT_REVIEWER_ROLES), async (req, res, next) => {
  try {
    const balance = await merchantService.adminGetSettlementBalance(req.params.id, req.query.currency);
    res.status(200).json(balance);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/refund-requests', requireRole(...FINANCE_OPERATOR_ROLES), async (req, res, next) => {
  try {
    const requests = await refundRequestService.adminListRefundRequests(req.query);
    res.status(200).json({ requests });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/refund-requests/:id/decision',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(refundRequestDecisionSchema),
  async (req, res, next) => {
    try {
      const request = await refundRequestService.adminDecideRefundRequest(req.params.id, req.body, ctxFrom(req));
      res.status(200).json(request);
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// M09: SMS gateway monitoring + USSD session monitoring
// ---------------------------------------------------------------------------

const smsConfigRequestSchema = z.object({
  mode: z.enum(['success', 'failure', 'delayed', 'outage']),
  delayMs: z.coerce.number().int().min(0).max(60000).optional(),
});

adminRouter.get('/sms/config', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const config = await smsAdminService.getConfig();
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/sms/config', requireRole(...FINANCE_OPERATOR_ROLES), validate(smsConfigRequestSchema), async (req, res, next) => {
  try {
    const config = await smsAdminService.setConfig(req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/sms/messages', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const messages = await smsAdminService.listMessages(req.query);
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/ussd/sessions', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const sessions = await ussdAdminService.listSessions(req.query);
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Module M11: Reconciliation
// ---------------------------------------------------------------------------

const importStatementRequestSchema = z.object({
  source: z.enum(['provider_statement', 'bank_statement']),
  providerName: z.string().trim().min(1).max(100),
  fileName: z.string().trim().min(1).max(200),
  csvContent: z.string().trim().min(1),
});
const batchListQuerySchema = z.object({
  source: z.enum(['provider_statement', 'bank_statement']).optional(),
  providerName: z.string().trim().min(1).optional(),
});
const recordListQuerySchema = z.object({
  batchId: z.string().trim().min(1).optional(),
  status: z.enum(['unmatched', 'matched', 'exception', 'duplicate', 'resolved', 'ignored']).optional(),
  providerName: z.string().trim().min(1).optional(),
});
const investigationNoteRequestSchema = z.object({ note: z.string().trim().min(1).max(2000) });
const resolveRecordRequestSchema = z.object({
  resolutionType: z.enum(['manual_match', 'write_off', 'duplicate_ignored', 'escalated_to_provider']),
  note: z.string().trim().max(2000).optional(),
  paymentId: z.string().trim().min(1).optional(),
});
const reportQuerySchema = z.object({
  providerName: z.string().trim().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

adminRouter.post(
  '/reconciliation/batches',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(importStatementRequestSchema),
  async (req, res, next) => {
    try {
      const batch = await reconciliationService.importStatement(req.body, ctxFrom(req));
      res.status(201).json(batch);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/reconciliation/batches', requireRole(...LEDGER_VIEWER_ROLES), validate(batchListQuerySchema, 'query'), async (req, res, next) => {
  try {
    const batches = await reconciliationService.listBatches(req.query);
    res.status(200).json({ batches });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/reconciliation/batches/:batchId', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const batch = await reconciliationService.getBatch(req.params.batchId);
    res.status(200).json(batch);
  } catch (err) {
    next(err);
  }
});

// The "unmatched transaction queue" (and, with ?status=exception, the exception queue) — brief items both live here.
adminRouter.get('/reconciliation/records', requireRole(...LEDGER_VIEWER_ROLES), validate(recordListQuerySchema, 'query'), async (req, res, next) => {
  try {
    const records = await reconciliationService.listRecords(req.query);
    res.status(200).json({ records });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/reconciliation/records/:recordId', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const record = await reconciliationService.getRecord(req.params.recordId);
    res.status(200).json(record);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/reconciliation/records/:recordId/notes',
  requireRole(...LEDGER_VIEWER_ROLES),
  validate(investigationNoteRequestSchema),
  async (req, res, next) => {
    try {
      const record = await reconciliationService.addInvestigationNote(req.params.recordId, req.body, ctxFrom(req));
      res.status(201).json(record);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/reconciliation/records/:recordId/resolve',
  requireRole(...FINANCE_OPERATOR_ROLES),
  validate(resolveRecordRequestSchema),
  async (req, res, next) => {
    try {
      const record = await reconciliationService.resolveRecord(req.params.recordId, req.body, ctxFrom(req));
      res.status(200).json(record);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get('/reconciliation/reports', requireRole(...LEDGER_VIEWER_ROLES), validate(reportQuerySchema, 'query'), async (req, res, next) => {
  try {
    const report = await reconciliationService.getReconciliationReport(req.query);
    res.status(200).json({ report });
  } catch (err) {
    next(err);
  }
});

// "Internal ledger reconciliation" — brief item; reuses M05's recomputed-vs-cached wallet balance check across every wallet.
adminRouter.get('/reconciliation/internal-ledger', requireRole(...LEDGER_VIEWER_ROLES), async (req, res, next) => {
  try {
    const summary = await reconciliationService.internalLedgerReconciliationSummary();
    res.status(200).json(summary);
  } catch (err) {
    next(err);
  }
});

export default adminRouter;
