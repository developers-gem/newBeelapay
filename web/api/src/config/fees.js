import { env } from './env.js';

/**
 * Customer pricing, from the client's pitch deck: a €1.50 one-time fee on a
 * customer's first successful payment, then no Beelapay fee.
 *
 * Wallets hold SSP and USD, so the €1.50 is set as a fixed amount in each
 * currency rather than converted live: customers can be told the price in
 * advance, and a rate-provider outage can never block a payment. Review the
 * amounts whenever the pound moves (see .env.example).
 */
export const ONE_TIME_FEE_MINOR = Object.freeze({
  SSP: env.ONE_TIME_FEE_MINOR_SSP,
  USD: env.ONE_TIME_FEE_MINOR_USD,
});

/**
 * Flat exchange charge, zero by default. What a bank or mobile-money provider
 * charges for a payout is not here: staff set it per provider (see
 * providerConfig.model.js), because it is the provider's price, not Beelapay's.
 */
export const FX_FEE_MINOR = Object.freeze({ SSP: env.FX_FEE_MINOR_SSP, USD: env.FX_FEE_MINOR_USD });
