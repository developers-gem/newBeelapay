import { logger } from '../../config/logger.js';

/** Sandbox email adapter — same role as smsAdapter.js, for the email channel. */
export async function sendEmail({ to, subject, body }) {
  logger.info({ to, subject, body }, '[sandbox-email] message "sent"');
  return { provider: 'sandbox', delivered: true };
}

export default { sendEmail };
