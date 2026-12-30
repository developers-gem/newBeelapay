import { env } from './env.js';

/**
 * PLACEHOLDERS. The client has not settled these yet, so they are starting
 * values only. Staff replace them under Admin > System configuration, with no
 * code change; what staff save always wins over what is written here.
 */

/** Price of one card. The client asked for EUR 5 for every card, for now. */
export const DEFAULT_CARD_PRICE_MINOR = Object.freeze({ SSP: env.CARD_PRICE_MINOR_SSP, USD: env.CARD_PRICE_MINOR_USD });

/** Yearly interest on a child's savings, in hundredths of a percent. */
export const DEFAULT_SAVINGS_INTEREST_BPS = Object.freeze({ SSP: env.SAVINGS_INTEREST_BPS, USD: env.SAVINGS_INTEREST_BPS });

/** Made-up charges: no bank or mobile-money company has given its prices yet. */
export const SAMPLE_PROVIDER_CHARGES_MINOR = Object.freeze(
  env.SAMPLE_PROVIDER_CHARGES === 'true'
    ? {
        bank_ssipss: { SSP: '150000', USD: '115' },
        mobile_money_momo: { SSP: '60000', USD: '45' },
        mobile_money_mgurush: { SSP: '50000', USD: '40' },
      }
    : {},
);

/**
 * Sample banks a customer can send money to. BeelaPay has no agreement with
 * any of them and the codes are made up, so never show this list publicly as
 * partners.
 */
export const SAMPLE_BANKS = Object.freeze([
  { code: 'KCB', name: 'KCB Bank South Sudan', active: true },
  { code: 'EQUITY', name: 'Equity Bank South Sudan', active: true },
  { code: 'ECOBANK', name: 'Ecobank South Sudan', active: true },
  { code: 'IVORY', name: 'Ivory Bank', active: true },
  { code: 'KUSH', name: 'Kush Bank', active: true },
  { code: 'EDEN', name: 'Eden Commercial Bank', active: true },
  { code: 'LIBERTY', name: 'Liberty Commercial Bank', active: true },
  { code: 'AFRILAND', name: 'Afriland First Bank South Sudan', active: true },
]);
