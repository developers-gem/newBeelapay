import { sendSms } from '../notifications/smsAdapter.js';
import { SmsMessage } from '../../models/smsMessage.model.js';
import { SmsConfig } from '../../models/smsConfig.model.js';
import { SMS_MESSAGE_TYPE, SMS_SIMULATION_MODE, SMS_DELIVERY_STATUS, SMS_DEFAULT_DELAY_MS } from '../../constants/sms.js';

/**
 * SMS notification adapter (Module M09). Builds on the existing sandbox
 * `sendSms` transport (services/notifications/smsAdapter.js, already used
 * by OTP delivery since the foundations phase) rather than replacing it,
 * and adds exactly what M09 asks for on top: typed message templates for
 * every notification the brief lists, a configurable mock-gateway
 * simulation mode mirroring M07's ProviderConfig pattern (so "simulate ...
 * delayed SMS messages" is something a test can actually configure and
 * observe), and a durable outbound log (`SmsMessage`) the admin SMS
 * monitoring view reads.
 *
 * "Use mock SMS delivery until actual provider credentials are supplied":
 * every path below ends at the same sandbox `sendSms` transport — there is
 * exactly one place (services/notifications/smsAdapter.js) that would be
 * swapped for a real gateway SDK call, matching the identical pattern
 * already used for the mock payment providers and the mock identity-
 * verification provider.
 */

const CONFIG_KEY = 'mock_sms_gateway';

async function getConfig() {
  let config = await SmsConfig.findOne({ gateway: CONFIG_KEY });
  if (!config) {
    config = await SmsConfig.create({ gateway: CONFIG_KEY, mode: SMS_SIMULATION_MODE.SUCCESS, delayMs: SMS_DEFAULT_DELAY_MS, updatedBy: null });
  }
  return config;
}

/**
 * Sends one typed SMS. Resolves once the message is QUEUED (and, for
 * `success`/`failure`/`outage` modes, immediately settled) — a `delayed`-
 * mode message resolves still QUEUED and is flipped to DELIVERED
 * asynchronously, exactly mirroring how M07's mock payment providers
 * self-deliver a delayed callback. Never throws on a simulated failure —
 * SMS delivery is best-effort notification, not a step the caller's own
 * business transaction should ever roll back on (a payment still settles
 * even if its confirmation SMS fails to "send").
 */
export async function sendTypedSms({ userId = null, to, type, body, correlationId = null }) {
  const config = await getConfig();
  const mode = config.mode;

  const message = await SmsMessage.create({
    userId,
    to,
    type,
    body,
    status: SMS_DELIVERY_STATUS.QUEUED,
    simulationMode: mode,
    queuedAt: new Date(),
    sentAt: null,
    deliveredAt: null,
    failedAt: null,
    failureReason: null,
    correlationId,
  });

  if (mode === SMS_SIMULATION_MODE.OUTAGE) {
    message.status = SMS_DELIVERY_STATUS.FAILED;
    message.failedAt = new Date();
    message.failureReason = 'Mock SMS gateway outage';
    await message.save();
    return { id: message.id, status: message.status };
  }

  if (mode === SMS_SIMULATION_MODE.FAILURE) {
    await sendSms({ to, body }).catch(() => {});
    message.status = SMS_DELIVERY_STATUS.FAILED;
    message.failedAt = new Date();
    message.failureReason = 'Mock SMS gateway reported a delivery failure';
    await message.save();
    return { id: message.id, status: message.status };
  }

  if (mode === SMS_SIMULATION_MODE.DELAYED) {
    message.sentAt = new Date();
    message.status = SMS_DELIVERY_STATUS.SENT;
    await message.save();
    setTimeout(async () => {
      try {
        await sendSms({ to, body });
        message.status = SMS_DELIVERY_STATUS.DELIVERED;
        message.deliveredAt = new Date();
        await message.save();
      } catch {
        message.status = SMS_DELIVERY_STATUS.FAILED;
        message.failedAt = new Date();
        message.failureReason = 'Delayed delivery failed';
        await message.save();
      }
    }, config.delayMs || SMS_DEFAULT_DELAY_MS).unref?.();
    return { id: message.id, status: message.status };
  }

  // success (default)
  await sendSms({ to, body });
  message.sentAt = new Date();
  message.status = SMS_DELIVERY_STATUS.DELIVERED;
  message.deliveredAt = new Date();
  await message.save();
  return { id: message.id, status: message.status };
}

export async function sendOtpSms({ userId, to, code, ttlMinutes, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.OTP,
    body: `Your BeelaPay verification code is ${code}. It expires in ${ttlMinutes} minutes.`,
    correlationId,
  });
}

export async function sendRegistrationConfirmationSms({ userId, to, legalName, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.REGISTRATION_CONFIRMATION,
    body: `Welcome to BeelaPay, ${legalName}! Your account is now active.`,
    correlationId,
  });
}

export async function sendTransactionDebitSms({ userId, to, amountMinor, currency, balanceMinor, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.TRANSACTION_DEBIT,
    body: `Debit: ${amountMinor} ${currency} (minor units). Available balance: ${balanceMinor} ${currency}.`,
    correlationId,
  });
}

export async function sendTransactionCreditSms({ userId, to, amountMinor, currency, balanceMinor, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.TRANSACTION_CREDIT,
    body: `Credit: ${amountMinor} ${currency} (minor units). Available balance: ${balanceMinor} ${currency}.`,
    correlationId,
  });
}

export async function sendPaymentConfirmationSms({ userId, to, amountMinor, currency, receiptNumber, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.PAYMENT_CONFIRMATION,
    body: `Payment of ${amountMinor} ${currency} (minor units) confirmed. Receipt ${receiptNumber}.`,
    correlationId,
  });
}

export async function sendSecurityAlertSms({ userId, to, message, correlationId }) {
  return sendTypedSms({
    userId,
    to,
    type: SMS_MESSAGE_TYPE.SECURITY_ALERT,
    body: `BeelaPay security alert: ${message}`,
    correlationId,
  });
}

export default {
  sendTypedSms,
  sendOtpSms,
  sendRegistrationConfirmationSms,
  sendTransactionDebitSms,
  sendTransactionCreditSms,
  sendPaymentConfirmationSms,
  sendSecurityAlertSms,
};
