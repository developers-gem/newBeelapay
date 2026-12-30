import { BankSsipssProvider } from './BankSsipssProvider.js';
import { MomoProvider } from './MomoProvider.js';
import { MGurushProvider } from './MGurushProvider.js';
import { PAYMENT_RAIL } from '../../constants/payments.js';

const instances = new Map();

/**
 * Single place that decides which concrete adapter backs each external
 * rail — mirrors `services/identityVerification/index.js` and
 * `services/fxRateProvider/index.js`. Swapping a mock for a certified real
 * integration later is a one-line change here.
 */
export function getPaymentProvider(rail) {
  if (!instances.has(rail)) {
    switch (rail) {
      case PAYMENT_RAIL.BANK_SSIPSS:
        instances.set(rail, new BankSsipssProvider());
        break;
      case PAYMENT_RAIL.MOBILE_MONEY_MOMO:
        instances.set(rail, new MomoProvider());
        break;
      case PAYMENT_RAIL.MOBILE_MONEY_MGURUSH:
        instances.set(rail, new MGurushProvider());
        break;
      default:
        throw new Error(`No payment provider adapter registered for rail "${rail}"`);
    }
  }
  return instances.get(rail);
}

export const ALL_EXTERNAL_PROVIDER_NAMES = [
  PAYMENT_RAIL.BANK_SSIPSS,
  PAYMENT_RAIL.MOBILE_MONEY_MOMO,
  PAYMENT_RAIL.MOBILE_MONEY_MGURUSH,
];

export default getPaymentProvider;
