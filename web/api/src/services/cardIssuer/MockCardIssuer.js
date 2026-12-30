import crypto from 'node:crypto';
import { env } from '../../config/env.js';

/**
 * Stand-in for a card issuer. BeelaPay has no issuing bank or card network
 * yet, so this makes up a token and last four digits, and signs the same
 * kind of purchase messages a real issuer would send. A real issuer replaces
 * this class in ./index.js; nothing else has to change.
 */
export class MockCardIssuer {
  isSandbox = true;

  /** A real issuer returns the same: never the full number. */
  async issueCard() {
    const now = new Date();
    return {
      issuerCardToken: `sandbox-card-${crypto.randomUUID()}`,
      last4: String(crypto.randomInt(0, 10000)).padStart(4, '0'),
      expiryMonth: now.getUTCMonth() + 1,
      expiryYear: now.getUTCFullYear() + 4,
    };
  }

  /** Tells the issuer about activate, freeze and close. BeelaPay refuses purchases by status itself, so nothing depends on this here. */
  async setCardStatus() {}

  sign(body) {
    return crypto.createHmac('sha256', env.CARD_ISSUER_WEBHOOK_SECRET).update(body).digest('hex');
  }

  verifySignature(rawBody, signature) {
    if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return false;
    return crypto.timingSafeEqual(Buffer.from(this.sign(rawBody), 'hex'), Buffer.from(signature, 'hex'));
  }
}
