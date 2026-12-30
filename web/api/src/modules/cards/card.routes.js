import { Router } from 'express';
import { orderCardRequestSchema, cardPinRequestSchema, closeCardRequestSchema, cardLimitsRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as cardService from './card.service.js';
import { ingestCardEvent } from './cardPurchase.service.js';

const respond = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json(await fn(req, { actor: req.user, correlationId: req.correlationId, ipAddress: req.ip }));
  } catch (err) {
    next(err);
  }
};

// Mounted at /api/v1/cards in app.js.
export const cardRouter = Router();
cardRouter.use(requireAuth);
cardRouter.get('/', respond(async (req) => ({ cards: await cardService.listCards(req.user) })));
cardRouter.get('/products', respond((req) => cardService.listProducts(req.user)));
cardRouter.post('/', validate(orderCardRequestSchema), respond((req, ctx) => cardService.orderCard(req.body, ctx), 201));
cardRouter.get('/:id/payments', respond(async (req) => ({ payments: await cardService.listCardPayments(req.params.id, req.user) })));
cardRouter.post('/:id/activate', validate(cardPinRequestSchema), respond((req, ctx) => cardService.activateCard(req.params.id, req.body, ctx)));
cardRouter.post('/:id/freeze', respond((req, ctx) => cardService.freezeCard(req.params.id, ctx)));
cardRouter.post('/:id/unfreeze', respond((req, ctx) => cardService.unfreezeCard(req.params.id, ctx)));
cardRouter.post('/:id/close', validate(closeCardRequestSchema), respond((req, ctx) => cardService.closeCard(req.params.id, req.body, ctx)));
cardRouter.patch('/:id/limits', validate(cardLimitsRequestSchema), respond((req, ctx) => cardService.setLimits(req.params.id, req.body, ctx)));

/** Messages from the card issuer. Mounted before the JSON parser: the signature covers the exact bytes sent. */
export const cardWebhookRouter = Router();
cardWebhookRouter.post('/', respond((req) => ingestCardEvent(req.body, req.headers['x-issuer-signature'])));

export default cardRouter;
