import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as notificationService from './notification.service.js';

// Mounted at /api/v1/me in app.js alongside profile.routes.js.
export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await notificationService.listNotifications(req.user.sub);
    res.status(200).json({ notifications });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/notifications/:id/read', async (req, res, next) => {
  try {
    const notification = await notificationService.markRead(req.params.id, req.user.sub);
    if (!notification) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
      return;
    }
    res.status(200).json(notification);
  } catch (err) {
    next(err);
  }
});

export default notificationRouter;
