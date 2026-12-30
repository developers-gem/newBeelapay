import { Router } from 'express';
import { initiatePaymentRequestSchema, confirmPaymentRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as paymentService from './payment.service.js';

// Mounted at /api/v1/payments in app.js — all routes require authentication.
export const paymentRouter = Router();
paymentRouter.use(requireAuth);

paymentRouter.post('/', validate(initiatePaymentRequestSchema), async (req, res, next) => {
  try {
    const payment = await paymentService.initiatePayment(
      { ...req.body, idempotencyKey: req.headers['idempotency-key'] },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(payment);
  } catch (err) {
    next(err);
  }
});

paymentRouter.get('/', async (req, res, next) => {
  try {
    const payments = await paymentService.listPaymentsForUser(req.user.sub);
    res.status(200).json({ payments });
  } catch (err) {
    next(err);
  }
});

paymentRouter.get('/one-time-fee', async (req, res, next) => {
  try {
    res.status(200).json(await paymentService.getOneTimeFee(String(req.query.currency || ''), req.user));
  } catch (err) {
    next(err);
  }
});

paymentRouter.get('/:id', async (req, res, next) => {
  try {
    const payment = await paymentService.getPayment(req.params.id, req.user);
    res.status(200).json(payment);
  } catch (err) {
    next(err);
  }
});

paymentRouter.post('/:id/confirm', validate(confirmPaymentRequestSchema), async (req, res, next) => {
  try {
    const payment = await paymentService.confirmPayment(
      req.params.id,
      { pin: req.body.pin },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(200).json(payment);
  } catch (err) {
    next(err);
  }
});

paymentRouter.get('/:id/receipt', async (req, res, next) => {
  try {
    const receipt = await paymentService.getReceipt(req.params.id, req.user);
    res.status(200).json(receipt);
  } catch (err) {
    next(err);
  }
});

export default paymentRouter;
