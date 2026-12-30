import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import * as ussdService from './ussd.service.js';

const ussdRequestSchema = z.object({
  sessionId: z.string().min(1).max(128),
  phoneNumber: z.string().min(5).max(20),
  // The newest keystroke segment only (see ussdSession.model.js's header
  // comment) — empty/omitted on the very first request of a session.
  input: z.string().max(160).optional().default(''),
  serviceCode: z.string().optional(), // accepted for aggregator-contract compatibility; unused (*247# is this deployment's only service code)
});

/**
 * Mounted at /api/v1/ussd in app.js. This is the one HTTP contract a real
 * telco/USSD aggregator's gateway would call on every key-press — see
 * documentation/14_M08_M09_Provider_Configuration_Requirements.md for what
 * a real aggregator integration needs in place of this mock endpoint.
 * Intentionally NOT behind requireAuth: a USSD gateway has no Beelapay JWT
 * to present, and the whole point of the PIN-based journeys is that the
 * phone number dialing in is itself the identity signal (the network
 * authenticated that the SIM is present) — this mirrors the same
 * "authenticity comes from a different signal than a JWT" reasoning
 * already applied to the M07 webhook route.
 */
export const ussdRouter = Router();

ussdRouter.post('/session', validate(ussdRequestSchema), async (req, res, next) => {
  try {
    const result = await ussdService.handleUssdRequest({
      sessionId: req.body.sessionId,
      phoneNumber: req.body.phoneNumber,
      input: req.body.input,
    });
    // Real USSD aggregators expect plain text, not JSON, but this mock
    // gateway is driven by the automated test suite and (optionally) a
    // thin web/mobile USSD simulator, so a small JSON envelope around the
    // same CON/END-prefixed screen text is far more useful here than a
    // raw text/plain body would be.
    res.status(200).json({ screen: result.screen, sessionStatus: result.sessionStatus });
  } catch (err) {
    next(err);
  }
});

export default ussdRouter;
