import crypto from 'node:crypto';
import { PaymentProviderAdapter } from './PaymentProviderAdapter.js';
import { ProviderOutageError } from './providerErrors.js';
import { dispatchProviderCallback } from './callbackDispatcher.js';
import { ProviderConfig } from '../../models/providerConfig.model.js';
import { env } from '../../config/env.js';
import { PROVIDER_SIMULATION_MODE } from '../../constants/payments.js';
import { logger } from '../../config/logger.js';

/**
 * Shared mock-provider behavior for every M07 payment-rail adapter. Per
 * the brief: "Do not assume provider API availability. Create mock
 * providers with configurable: Success, Failure, Timeout, Delayed
 * response, Duplicate callback, Invalid callback, Provider outage."
 *
 * `initiatePayout` never blocks waiting for final settlement — a real
 * payment rail is asynchronous, so this mock is too. It resolves quickly
 * with 'accepted'/'rejected' (or throws on outage), and — except in
 * 'timeout' mode — schedules a webhook callback to arrive later, signed
 * exactly as a real provider's callback would be, and delivered through
 * the same verification path the real `/webhooks/payments/:provider` HTTP
 * route uses (see callbackDispatcher.js). This is an in-process
 * self-delivery, not a real outbound network call, which keeps the mock
 * fully usable in network-restricted environments while still exercising
 * genuine HMAC signature creation/verification and genuine asynchronous
 * timing.
 */
export class MockProviderBase extends PaymentProviderAdapter {
  constructor(providerName) {
    super();
    this._providerName = providerName;
  }

  get providerName() {
    return this._providerName;
  }

  async getConfig() {
    let config = await ProviderConfig.findOne({ provider: this._providerName });
    if (!config) {
      config = await ProviderConfig.create({ provider: this._providerName, mode: PROVIDER_SIMULATION_MODE.SUCCESS, delayMs: 300 });
    }
    return config;
  }

  _canonicalize(payload) {
    // Deterministic key ordering so the same payload always signs the same
    // way, regardless of property insertion order.
    return JSON.stringify(payload, Object.keys(payload).sort());
  }

  sign(payload) {
    const body = this._canonicalize(payload);
    const signature = crypto.createHmac('sha256', env.PAYMENT_PROVIDER_WEBHOOK_SECRET).update(body).digest('hex');
    return { body, signature };
  }

  verifySignature(rawBody, signatureHeader) {
    if (!signatureHeader || typeof signatureHeader !== 'string') return false;
    const bodyString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
    const expected = crypto.createHmac('sha256', env.PAYMENT_PROVIDER_WEBHOOK_SECRET).update(bodyString).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const givenBuf = Buffer.from(String(signatureHeader), 'hex');
    if (expectedBuf.length !== givenBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, givenBuf);
  }

  async initiatePayout({ amountMinor, currency, beneficiary, correlationId, idempotencyKey }) {
    const config = await this.getConfig();
    const providerRef = `${this._providerName}-${crypto.randomUUID()}`;

    if (config.mode === PROVIDER_SIMULATION_MODE.OUTAGE) {
      throw new ProviderOutageError(this._providerName);
    }

    if (config.mode === PROVIDER_SIMULATION_MODE.FAILURE) {
      return {
        status: 'rejected',
        errorCode: 'PROVIDER_REJECTED',
        errorMessage: `${this._providerName} declined the payout (simulated failure mode)`,
      };
    }

    // SUCCESS, TIMEOUT, DELAYED, DUPLICATE_CALLBACK and INVALID_CALLBACK
    // all accept the request synchronously — they differ only in whether,
    // and how, a callback eventually follows.
    const acceptance = { status: 'accepted', providerRef };

    if (config.mode === PROVIDER_SIMULATION_MODE.TIMEOUT) {
      // The provider acknowledged receipt and then — per the simulation —
      // never calls back. Nothing is scheduled; the payment will sit in
      // PROCESSING/PENDING until manual exception recovery resolves it.
      logger.warn({ provider: this._providerName, providerRef }, 'Simulated provider timeout — no callback will be delivered');
      return acceptance;
    }

    const delayMs = config.mode === PROVIDER_SIMULATION_MODE.DELAYED ? config.delayMs : Math.min(config.delayMs, 300);
    this._scheduleCallback({ config, providerRef, amountMinor, currency, beneficiary, correlationId, idempotencyKey, delayMs });

    return acceptance;
  }

  _scheduleCallback({ config, providerRef, amountMinor, currency, correlationId, delayMs }) {
    const deliver = async () => {
      const basePayload = {
        eventId: crypto.randomUUID(),
        provider: this._providerName,
        providerRef,
        outcome: 'success',
        amountMinor,
        currency,
        correlationId,
        occurredAt: new Date().toISOString(),
      };

      if (config.mode === PROVIDER_SIMULATION_MODE.INVALID_CALLBACK) {
        const { body } = this.sign(basePayload);
        // Deliver with a deliberately broken signature — exercises
        // invalid-signature handling / dead-letter routing.
        await dispatchProviderCallback(this._providerName, body, 'deadbeef'.repeat(8));
        return;
      }

      const { body, signature } = this.sign(basePayload);
      await dispatchProviderCallback(this._providerName, body, signature);

      if (config.mode === PROVIDER_SIMULATION_MODE.DUPLICATE_CALLBACK) {
        // Same eventId, delivered again shortly after — exercises replay protection.
        setTimeout(() => {
          dispatchProviderCallback(this._providerName, body, signature).catch(() => {});
        }, 50);
      }
    };

    setTimeout(() => {
      deliver().catch((err) => logger.error({ err, provider: this._providerName }, 'Mock provider callback delivery failed'));
    }, delayMs);
  }
}

export default MockProviderBase;
