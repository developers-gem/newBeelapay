import { MockCardIssuer } from './MockCardIssuer.js';

/** The one place that decides which card issuer is used. */
export const cardIssuer = new MockCardIssuer();
