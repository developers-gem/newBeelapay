import { Router } from 'express';
import { z } from 'zod';
import {
  registerMerchantRequestSchema,
  updateMerchantProfileRequestSchema,
  submitMerchantKybRequestSchema,
  createPaymentRequestSchema,
  createRefundRequestSchema,
  merchantReportQuerySchema,
} from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as merchantService from './merchant.service.js';
import * as qrPaymentService from './qrPayment.service.js';
import * as refundRequestService from './refundRequest.service.js';

const balanceQuerySchema = z.object({ currency: z.enum(['SSP', 'USD']) });

/**
 * Merchant portal — the customer-owner's own routes (Module M08).
 * Authorization throughout is ownership-based (does the caller own this
 * Merchant record), the same pattern wallet/beneficiary ownership checks
 * already use — never RBAC-role-based, since a merchant has no separate
 * login identity from its owning customer. Mounted at /api/v1/merchants in
 * app.js. The admin approval/monitoring side lives under
 * /api/v1/admin/merchants (see modules/admin/admin.routes.js).
 */
export const merchantRouter = Router();
merchantRouter.use(requireAuth);

merchantRouter.post('/', validate(registerMerchantRequestSchema), async (req, res, next) => {
  try {
    const merchant = await merchantService.registerMerchant(req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(201).json(merchant);
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/', async (req, res, next) => {
  try {
    const merchants = await merchantService.listMerchantsForOwner(req.user.sub);
    res.status(200).json({ merchants });
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id', async (req, res, next) => {
  try {
    const merchant = await merchantService.getMerchant(req.params.id, req.user);
    res.status(200).json(merchant);
  } catch (err) {
    next(err);
  }
});

merchantRouter.patch('/:id', validate(updateMerchantProfileRequestSchema), async (req, res, next) => {
  try {
    const merchant = await merchantService.updateBusinessProfile(req.params.id, req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(merchant);
  } catch (err) {
    next(err);
  }
});

merchantRouter.post('/:id/kyb/submit', validate(submitMerchantKybRequestSchema), async (req, res, next) => {
  try {
    const merchant = await merchantService.submitKyb(req.params.id, req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(merchant);
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/balance', validate(balanceQuerySchema, 'query'), async (req, res, next) => {
  try {
    const balance = await merchantService.getSettlementBalance(req.params.id, req.query.currency, req.user);
    res.status(200).json(balance);
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/transactions', async (req, res, next) => {
  try {
    const transactions = await merchantService.listTransactions(req.params.id, req.user, { status: req.query.status });
    res.status(200).json({ transactions });
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/settlements', async (req, res, next) => {
  try {
    const settlements = await merchantService.listSettlements(req.params.id, req.user);
    res.status(200).json({ settlements });
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/reports', validate(merchantReportQuerySchema, 'query'), async (req, res, next) => {
  try {
    const report = await merchantService.getReport(req.params.id, req.user, req.query);
    res.status(200).json({ report });
  } catch (err) {
    next(err);
  }
});

// -- Dynamic QR / payment requests -------------------------------------------

merchantRouter.post('/:id/payment-requests', validate(createPaymentRequestSchema), async (req, res, next) => {
  try {
    const request = await qrPaymentService.createPaymentRequest(req.params.id, req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(201).json(request);
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/payment-requests', async (req, res, next) => {
  try {
    const requests = await qrPaymentService.listPaymentRequests(req.params.id, { actor: req.user }, { status: req.query.status });
    res.status(200).json({ requests });
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/payment-requests/:requestId/qr', async (req, res, next) => {
  try {
    const result = await qrPaymentService.getPaymentRequestQrImage(req.params.requestId, { actor: req.user });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

merchantRouter.delete('/payment-requests/:requestId', async (req, res, next) => {
  try {
    const request = await qrPaymentService.cancelPaymentRequest(req.params.requestId, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(request);
  } catch (err) {
    next(err);
  }
});

// -- Refund requests ----------------------------------------------------------

merchantRouter.post('/:id/refund-requests', validate(createRefundRequestSchema), async (req, res, next) => {
  try {
    const request = await refundRequestService.requestRefund(req.params.id, req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(201).json(request);
  } catch (err) {
    next(err);
  }
});

merchantRouter.get('/:id/refund-requests', async (req, res, next) => {
  try {
    const requests = await refundRequestService.listRefundRequests(req.params.id, { actor: req.user });
    res.status(200).json({ requests });
  } catch (err) {
    next(err);
  }
});

export default merchantRouter;

/**
 * Customer-facing (any authenticated customer, not just the merchant
 * owner) lookup of a payment request — used by the QR-scan / "pay by
 * merchant code" flow before a payment is initiated, so the paying
 * customer's app can show "Pay <business name> — 5,000.00 SSP" before
 * asking for their PIN. Mounted separately at /api/v1/pay in app.js so it
 * reads naturally as "resolve what I'm about to pay", distinct from the
 * merchant-owner-only /merchants namespace above.
 */
export const customerQrRouter = Router();
customerQrRouter.use(requireAuth);

customerQrRouter.get('/resolve', async (req, res, next) => {
  try {
    const { requestId, reference } = req.query;
    if (!requestId && !reference) {
      res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'requestId or reference is required' } });
      return;
    }
    const resolved = await qrPaymentService.resolvePaymentRequestForCustomer({ requestId, reference });
    res.status(200).json(resolved);
  } catch (err) {
    next(err);
  }
});
