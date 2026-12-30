/**
 * SMS notification channel (Module M09). Mirrors the M07 mock-provider
 * pattern exactly (constants/payments.js's PROVIDER_SIMULATION_MODE +
 * ProviderConfig): a configurable mock gateway, never a real SMS vendor,
 * until real provider credentials are supplied (brief: "Use mock SMS
 * delivery until actual provider credentials are supplied").
 */
export const SMS_MESSAGE_TYPE = Object.freeze({
  OTP: 'otp',
  REGISTRATION_CONFIRMATION: 'registration_confirmation',
  TRANSACTION_DEBIT: 'transaction_debit',
  TRANSACTION_CREDIT: 'transaction_credit',
  PAYMENT_CONFIRMATION: 'payment_confirmation',
  SECURITY_ALERT: 'security_alert',
});

/** A reuse of the same seven provider-simulation behaviors M07 already standardized on — a mock SMS gateway has exactly the same realistic failure modes as a mock payment provider (brief tests ask for "delayed SMS messages" specifically). */
export const SMS_SIMULATION_MODE = Object.freeze({
  SUCCESS: 'success',
  FAILURE: 'failure',
  DELAYED: 'delayed',
  OUTAGE: 'outage',
});

export const SMS_DELIVERY_STATUS = Object.freeze({
  QUEUED: 'queued',
  SENT: 'sent',
  DELIVERED: 'delivered',
  FAILED: 'failed',
});

/** How long a `delayed`-mode mock message sits QUEUED before flipping to DELIVERED. */
export const SMS_DEFAULT_DELAY_MS = 150;

export default {
  SMS_MESSAGE_TYPE,
  SMS_SIMULATION_MODE,
  SMS_DELIVERY_STATUS,
  SMS_DEFAULT_DELAY_MS,
};
