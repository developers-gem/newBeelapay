import { Router } from 'express';
import {
  registerRequestSchema,
  loginRequestSchema,
  refreshRequestSchema,
  otpRequestSchema,
  otpVerifySchema,
  forgotPasswordRequestSchema,
  resetPasswordRequestSchema,
  createPinRequestSchema,
  verifyPinRequestSchema,
  logoutRequestSchema,
  changePasswordRequestSchema,
} from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { otpRequestLimiter, loginLimiter, passwordResetLimiter } from '../../middleware/rateLimit.js';
import {
  registerHandler,
  otpRequestHandler,
  otpVerifyHandler,
  loginHandler,
  refreshHandler,
  logoutHandler,
  forgotPasswordHandler,
  resetPasswordHandler,
  createPinHandler,
  verifyPinHandler,
  meHandler,
  changePasswordHandler,
} from './auth.controller.js';

// Mounted at /api/v1/auth in app.js
export const authRouter = Router();

authRouter.post('/register', validate(registerRequestSchema), registerHandler);
authRouter.post('/otp/request', otpRequestLimiter, validate(otpRequestSchema), otpRequestHandler);
authRouter.post('/otp/verify', validate(otpVerifySchema), otpVerifyHandler);
authRouter.post('/login', loginLimiter, validate(loginRequestSchema), loginHandler);
authRouter.post('/refresh', validate(refreshRequestSchema), refreshHandler);
authRouter.post('/logout', validate(logoutRequestSchema), logoutHandler);
authRouter.post(
  '/forgot-password',
  passwordResetLimiter,
  validate(forgotPasswordRequestSchema),
  forgotPasswordHandler,
);
authRouter.post('/reset-password', validate(resetPasswordRequestSchema), resetPasswordHandler);
authRouter.post('/change-password', passwordResetLimiter, requireAuth, validate(changePasswordRequestSchema), changePasswordHandler);
authRouter.post('/pin', requireAuth, validate(createPinRequestSchema), createPinHandler);
authRouter.post('/pin/verify', requireAuth, validate(verifyPinRequestSchema), verifyPinHandler);

// Mounted directly at /api/v1/me in app.js (matches openapi.yaml's top-level /me path)
export const meRouter = Router();
meRouter.get('/', requireAuth, meHandler);

export default authRouter;
