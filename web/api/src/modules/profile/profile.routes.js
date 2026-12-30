import { Router } from 'express';
import { updateProfileRequestSchema, consentUpdateRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as profileService from './profile.service.js';

// Mounted at /api/v1/me in app.js, alongside auth's meRouter (GET /).
export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.patch('/', validate(updateProfileRequestSchema), async (req, res, next) => {
  try {
    const profile = await profileService.updateProfile(req.user.sub, req.body, {
      correlationId: req.correlationId,
    });
    res.status(200).json(profile);
  } catch (err) {
    next(err);
  }
});

profileRouter.get('/consents', async (req, res, next) => {
  try {
    const consents = await profileService.listConsents(req.user.sub);
    res.status(200).json({ consents });
  } catch (err) {
    next(err);
  }
});

profileRouter.post('/consents', validate(consentUpdateRequestSchema), async (req, res, next) => {
  try {
    const consents = await profileService.setConsent(req.user.sub, req.body.type, req.body.granted, {
      correlationId: req.correlationId,
    });
    res.status(200).json({ consents });
  } catch (err) {
    next(err);
  }
});

profileRouter.get('/devices', async (req, res, next) => {
  try {
    const devices = await profileService.listDevices(req.user.sub);
    res.status(200).json({ devices });
  } catch (err) {
    next(err);
  }
});

profileRouter.delete('/devices/:deviceId', async (req, res, next) => {
  try {
    await profileService.revokeDevice(req.user.sub, req.params.deviceId, {
      correlationId: req.correlationId,
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default profileRouter;
