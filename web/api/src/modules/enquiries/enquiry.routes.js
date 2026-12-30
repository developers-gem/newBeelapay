import { Router } from 'express';
import { enquiryRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { enquiryLimiter } from '../../middleware/rateLimit.js';
import * as enquiryService from './enquiry.service.js';

/** Public: the website's contact form. No sign-in, so it is rate-limited and returns nothing that was stored. */
export const enquiryRouter = Router();

enquiryRouter.post('/', enquiryLimiter, validate(enquiryRequestSchema), async (req, res, next) => {
  try {
    await enquiryService.submitEnquiry(req.body);
    res.status(201).json({ received: true });
  } catch (err) {
    next(err);
  }
});

export default enquiryRouter;
