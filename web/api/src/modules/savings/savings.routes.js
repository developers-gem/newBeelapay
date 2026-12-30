import { Router } from 'express';
import { createSavingsRequestSchema, updateSavingsRequestSchema, addSavingsMoneyRequestSchema, automaticSavingRequestSchema, takeOutSavingsRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as savingsService from './savings.service.js';

const respond = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json(await fn(req, { actor: req.user, correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
};
const withKey = (req) => ({ ...req.body, idempotencyKey: req.headers['idempotency-key'] });

// Mounted at /api/v1/savings in app.js.
export const savingsRouter = Router();
savingsRouter.use(requireAuth);
savingsRouter.get('/', respond(async (req) => ({ savings: await savingsService.listSavings(req.user) })));
savingsRouter.post('/', validate(createSavingsRequestSchema), respond((req, ctx) => savingsService.createSavings(req.body, ctx), 201));
savingsRouter.patch('/:id', validate(updateSavingsRequestSchema), respond((req, ctx) => savingsService.updateSavings(req.params.id, req.body, ctx)));
savingsRouter.put('/:id/automatic', validate(automaticSavingRequestSchema), respond((req, ctx) => savingsService.setAutomaticSaving(req.params.id, req.body, ctx)));
savingsRouter.delete('/:id/automatic', respond((req, ctx) => savingsService.stopAutomaticSaving(req.params.id, ctx)));
savingsRouter.post('/:id/deposits', validate(addSavingsMoneyRequestSchema), respond((req, ctx) => savingsService.addMoney(req.params.id, withKey(req), ctx), 201));
savingsRouter.post('/:id/withdrawals', validate(takeOutSavingsRequestSchema), respond((req, ctx) => savingsService.takeOutMoney(req.params.id, withKey(req), ctx), 201));

export default savingsRouter;
