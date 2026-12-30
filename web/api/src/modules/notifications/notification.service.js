import { Notification } from '../../models/notification.model.js';

/**
 * Transaction notifications (Module M07, functionality item 15). Deliberately
 * a thin, single call-site helper — see notification.model.js's header for
 * the explicit scope decision (in-app record, not a push-delivery system).
 */
export async function notify({ userId, type, title, body, paymentId = null }) {
  return Notification.create({ userId, type, title, body, paymentId, readAt: null });
}

export function serializeNotification(notification) {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    paymentId: notification.paymentId ? String(notification.paymentId) : null,
    readAt: notification.readAt,
    createdAt: notification.createdAt,
  };
}

export async function listNotifications(userId, { limit = 50 } = {}) {
  const notifications = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(limit);
  return notifications.map(serializeNotification);
}

export async function markRead(notificationId, userId) {
  const notification = await Notification.findOne({ _id: notificationId, userId });
  if (!notification) return null;
  notification.readAt = new Date();
  await notification.save();
  return serializeNotification(notification);
}

export default { notify, listNotifications, markRead, serializeNotification };
