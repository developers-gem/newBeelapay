import mongoose from 'mongoose';
import { NOTIFICATION_TYPE } from '../constants/payments.js';

/**
 * In-app transaction notifications (Module M07, "Transaction
 * notifications"). Deliberately simple for this MVP phase: a per-user,
 * read/unread record a client polls via GET /me/notifications — not a push
 * delivery system. ../mobile already has a push-notification interface
 * (Firebase) from an earlier phase; wiring these records to an actual push
 * send is a follow-up, not invented here.
 */
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: Object.values(NOTIFICATION_TYPE), required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, createdAt: -1 });

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export default Notification;
