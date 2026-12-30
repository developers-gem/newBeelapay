import { Router } from 'express';
import {
  createFamilyRequestSchema,
  createInvitationRequestSchema,
  acceptInvitationRequestSchema,
  updateMemberPermissionsRequestSchema,
} from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import * as familyService from './family.service.js';

// Mounted at /api/v1/family in app.js.
export const familyRouter = Router();
familyRouter.use(requireAuth);

familyRouter.post('/', validate(createFamilyRequestSchema), async (req, res, next) => {
  try {
    const family = await familyService.createFamily({ name: req.body.name }, { actor: req.user, correlationId: req.correlationId });
    res.status(201).json(family);
  } catch (err) {
    next(err);
  }
});

familyRouter.get('/me', async (req, res, next) => {
  try {
    const result = await familyService.getMyFamily(req.user.sub);
    if (!result) return res.status(404).json({ message: 'You are not part of a family yet' });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

familyRouter.get('/:familyId/members', async (req, res, next) => {
  try {
    const members = await familyService.listMembers(req.params.familyId, req.user.sub);
    res.status(200).json({ members });
  } catch (err) {
    next(err);
  }
});

familyRouter.post('/:familyId/invitations', validate(createInvitationRequestSchema), async (req, res, next) => {
  try {
    const invitation = await familyService.createInvitation(
      { familyId: req.params.familyId, phone: req.body.phone },
      { actor: req.user, correlationId: req.correlationId },
    );
    res.status(201).json(invitation);
  } catch (err) {
    next(err);
  }
});

familyRouter.post('/invitations/accept', validate(acceptInvitationRequestSchema), async (req, res, next) => {
  try {
    const result = await familyService.acceptInvitation({ token: req.body.token }, { actor: req.user, correlationId: req.correlationId });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

familyRouter.patch(
  '/:familyId/members/:userId',
  validate(updateMemberPermissionsRequestSchema),
  async (req, res, next) => {
    try {
      const member = await familyService.updateMember(req.params.familyId, req.params.userId, req.body, {
        actor: req.user,
        correlationId: req.correlationId,
      });
      res.status(200).json(member);
    } catch (err) {
      next(err);
    }
  },
);

familyRouter.delete('/:familyId/members/:userId', async (req, res, next) => {
  try {
    if (req.params.userId === req.user.sub) throw ApiError.badRequest('Use a different account to remove yourself');
    const member = await familyService.removeMember(req.params.familyId, req.params.userId, {
      actor: req.user,
      correlationId: req.correlationId,
    });
    res.status(200).json(member);
  } catch (err) {
    next(err);
  }
});

export default familyRouter;
