/**
 * The interface every payment-rail integration adapter implements (Module
 * M07's "Provider Architecture": "Build independent integration adapters
 * for: South Sudan banking/payment rails, SSIPSS, mobile money providers,
 * MoMo, mGurush... Do not assume provider API availability."). Payment
 * orchestration (payment.service.js) only ever calls through this
 * interface — never a concrete provider class directly — so adding a real
 * provider later, or replacing a mock with a certified live integration,
 * is a change to one factory function (`services/paymentProviders/index.js`)
 * and nothing else in the codebase. This exactly mirrors the
 * `IdentityVerificationProvider`/`FxRateProvider` adapter pattern already
 * used for M02/M06.
 *
 * CRITICAL: an adapter's job is to ask the external rail to move money and
 * to report back what happened. It never touches a wallet balance itself —
 * only `payment.service.js`, by calling `@beelapay/financial-core`'s
 * `postJournal`/`placeHold`/`captureHold`/`releaseHold`, may do that.
 */
export class PaymentProviderAdapter {
  /** @returns {string} a stable identifier, e.g. 'bank_ssipss', 'mobile_money_momo'. */
  get providerName() {
    throw new Error('providerName must be implemented');
  }

  /**
   * Ask the provider to execute a payout. Must resolve quickly (this is a
   * request to *initiate*, not to wait for final settlement) with one of:
   *   { status: 'accepted', providerRef }   — provider took the request; a callback will confirm/deny it later
   *   { status: 'rejected', errorCode, errorMessage } — provider synchronously declined (e.g. invalid account)
   * or throw a ProviderOutageError if the provider cannot be reached at all.
   */
  // eslint-disable-next-line no-unused-vars
  async initiatePayout({ amountMinor, currency, beneficiary, correlationId, idempotencyKey }) {
    throw new Error('initiatePayout must be implemented');
  }

  /**
   * Verify a callback's signature. Must be constant-time and must never
   * throw on a malformed signature — return false instead, so the caller
   * can route it to dead-letter handling rather than crashing the webhook
   * endpoint.
   */
  // eslint-disable-next-line no-unused-vars
  verifySignature(rawBody, signatureHeader) {
    throw new Error('verifySignature must be implemented');
  }
}

export default PaymentProviderAdapter;
