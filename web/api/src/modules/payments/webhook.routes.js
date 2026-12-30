import { Router } from 'express';
import * as paymentService from './payment.service.js';
import { logger } from '../../config/logger.js';

/**
 * Inbound payment-provider webhook callbacks (Module M07). Mounted at
 * /api/v1/webhooks/payments in app.js — deliberately BEFORE the global
 * `express.json()` body parser and with its own `express.raw()` parser, so
 * HMAC signature verification runs over the exact bytes the provider
 * signed, not a re-serialized JSON object (the same practice a real
 * provider's webhook — e.g. Stripe's — requires). Never behind
 * `requireAuth`: an external provider cannot present one of our JWTs:
 * authenticity here comes entirely from the signature.
 */
export const webhookRouter = Router();

webhookRouter.post('/:provider', async (req, res) => {
  // req.body is a Buffer here (see the express.raw() middleware mounted
  // alongside this router in app.js), never JSON-parsed by Express itself.
  const signatureHeader = req.headers['x-provider-signature'];
  try {
    const result = await paymentService.ingestProviderCallback(req.params.provider, req.body, signatureHeader);
    // Always 200: a provider should not endlessly retry a callback we have
    // already classified (applied/duplicate/unmatched/invalid) — anything
    // needing a human is routed to the dead-letter queue instead, not
    // signaled back to the provider as an HTTP failure.
    res.status(200).json({ received: true, outcome: result.outcome });
  } catch (err) {
    // Deliberately caught here rather than passed to the global error
    // handler: an unexpected failure this early (e.g. an unknown
    // `:provider`) must still not trigger provider retry-storms, and
    // nothing about it is the provider's fault to fix by retrying.
    logger.error({ err, provider: req.params.provider }, 'Unhandled error ingesting provider webhook callback');
    res.status(200).json({ received: true, outcome: 'error' });
  }
});

export default webhookRouter;
