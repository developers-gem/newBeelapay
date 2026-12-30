import { Router } from 'express';
import { createBeneficiaryRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { listAvailableBanks } from '../settings/settings.service.js';
import * as beneficiaryService from './beneficiary.service.js';

// Mounted at /api/v1/beneficiaries in app.js — all routes require authentication.
export const beneficiaryRouter = Router();
beneficiaryRouter.use(requireAuth);

beneficiaryRouter.post('/', validate(createBeneficiaryRequestSchema), async (req, res, next) => {
  try {
    const beneficiary = await beneficiaryService.createBeneficiary(req.body, {
      actor: req.user,
      correlationId: req.correlationId,
    });
    res.status(201).json(beneficiary);
  } catch (err) {
    next(err);
  }
});

beneficiaryRouter.get('/', async (req, res, next) => {
  try {
    const beneficiaries = await beneficiaryService.listBeneficiaries(req.user.sub);
    res.status(200).json({ beneficiaries });
  } catch (err) {
    next(err);
  }
});

/** The banks money can be sent to. */
beneficiaryRouter.get('/banks', async (req, res, next) => {
  try {
    res.status(200).json({ banks: await listAvailableBanks() });
  } catch (err) {
    next(err);
  }
});

beneficiaryRouter.delete('/:id', async (req, res, next) => {
  try {
    await beneficiaryService.removeBeneficiary(req.params.id, { actor: req.user, correlationId: req.correlationId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default beneficiaryRouter;
