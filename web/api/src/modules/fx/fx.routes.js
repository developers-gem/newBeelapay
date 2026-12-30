import { Router } from 'express';
import { z } from 'zod';
import { createFxQuoteRequestSchema, convertFxQuoteRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as fxService from './fx.service.js';

const rateQuerySchema = z.object({ base: z.string().length(3), quote: z.string().length(3) });

// Mounted at /api/v1/fx in app.js.
export const fxRouter = Router();
fxRouter.use(requireAuth);

fxRouter.get('/rates', validate(rateQuerySchema, 'query'), async (req, res, next) => {
  try {
    const rate = await fxService.getRate(req.query.base.toUpperCase(), req.query.quote.toUpperCase());
    res.status(200).json(rate);
  } catch (err) {
    next(err);
  }
});

fxRouter.post('/quotes', validate(createFxQuoteRequestSchema), async (req, res, next) => {
  try {
    const quote = await fxService.createQuote(req.body, { actor: req.user, correlationId: req.correlationId });
    res.status(201).json(quote);
  } catch (err) {
    next(err);
  }
});

fxRouter.post('/quotes/:id/lock', async (req, res, next) => {
  try {
    const quote = await fxService.lockQuote(req.params.id, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(quote);
  } catch (err) {
    next(err);
  }
});

fxRouter.post('/quotes/:id/convert', validate(convertFxQuoteRequestSchema), async (req, res, next) => {
  try {
    const result = await fxService.convertQuote(
      {
        quoteId: req.params.id,
        sourceWalletId: req.body.sourceWalletId,
        targetWalletId: req.body.targetWalletId,
        idempotencyKey: req.headers['idempotency-key'],
      },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

export default fxRouter;
