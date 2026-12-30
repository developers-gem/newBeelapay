import { logger } from '../../config/logger.js';
import { env } from '../../config/env.js';

/**
 * Sandbox SMS adapter — stands in for the real SMS gateway adapter
 * described in 03_System_Architecture_Database_API_Integration.md Part D
 * ("SmsGatewayAdapter"). No real SMS is ever sent from this foundations
 * phase. It logs the message (useful for local dev/testing) and, outside
 * production/staging, returns the message body so automated tests and
 * local development can read the OTP without a real phone — this return
 * value must never be wired into a production/staging response path.
 */
export async function sendSms({ to, body }) {
  logger.info({ to, body }, '[sandbox-sms] message "sent"');
  return { provider: 'sandbox', delivered: true, body };
}

export function otpAllowedInResponse() {
  return env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
}

export default { sendSms, otpAllowedInResponse };
