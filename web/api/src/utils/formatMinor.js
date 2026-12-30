import { fromMinorUnits } from '@beelapay/financial-core/src/money.js';

/** e.g. '1,250.00 SSP', for messages to customers. */
export function formatMinor(minor, currency) {
  const [whole, decimals] = String(fromMinorUnits(BigInt(minor), currency)).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${decimals ? `.${decimals}` : ''} ${currency}`;
}
