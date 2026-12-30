/**
 * Money handling for the ledger: integer minor units as BigInt, never
 * JavaScript floating point, per the brief's non-negotiable rule ("Never
 * use JavaScript floating-point arithmetic for money. Use integer minor
 * units or an appropriate precise decimal representation. Record currency
 * and precision with every financial amount.").
 *
 * Every amount that crosses a trust boundary (HTTP request/response, a
 * Postgres BIGINT column) is a decimal-digit string or a BigInt — never a
 * JS `number` — so there is no IEEE-754 rounding anywhere in the posting
 * path. `number` only appears for genuinely small, non-financial counters
 * (e.g. an array length).
 */

/** Minor-unit precision (decimal places) for every currency this MVP configuration knows about. */
export const CURRENCY_PRECISION = Object.freeze({
  SSP: 2,
  KES: 2,
  UGX: 2, // many real-world UGX transactions round to whole shillings, but the
  // currency itself has 2 decimal places (butut/cents) — this MVP keeps the
  // ledger internally precise and leaves display rounding to the client.
  USD: 2,
  GBP: 2,
  AUD: 2,
  EUR: 2,
  CAD: 2,
  AED: 2,
});

export const SUPPORTED_CURRENCIES = Object.freeze(Object.keys(CURRENCY_PRECISION));

export function isSupportedCurrency(currency) {
  return Object.prototype.hasOwnProperty.call(CURRENCY_PRECISION, currency);
}

export function assertSupportedCurrency(currency) {
  if (!isSupportedCurrency(currency)) {
    throw new Error(`Unsupported currency: ${currency}`);
  }
}

/**
 * Parses a decimal-string amount (e.g. "1250.50") into an integer minor-unit
 * BigInt (e.g. 125050n for a 2-decimal currency). Rejects anything that
 * isn't a plain, non-negative decimal string with at most the currency's
 * precision — in particular, rejects numbers (a `number` is not an
 * acceptable money input anywhere in this module) and scientific notation.
 */
export function toMinorUnits(amountDecimalString, currency) {
  assertSupportedCurrency(currency);
  if (typeof amountDecimalString !== 'string') {
    throw new TypeError('Monetary amounts must be passed as decimal strings, never numbers');
  }
  const precision = CURRENCY_PRECISION[currency];
  const pattern = new RegExp(`^\\d+(\\.\\d{1,${precision}})?$`);
  if (!pattern.test(amountDecimalString)) {
    throw new Error(
      `Invalid amount "${amountDecimalString}" for ${currency} (expected a non-negative decimal string with up to ${precision} decimal places)`,
    );
  }
  const [whole, fraction = ''] = amountDecimalString.split('.');
  const paddedFraction = fraction.padEnd(precision, '0');
  return BigInt(whole) * 10n ** BigInt(precision) + BigInt(paddedFraction || '0');
}

/** Formats an integer minor-unit amount (BigInt or an integer string) back to a decimal string for display/API responses. */
export function fromMinorUnits(amountMinorUnits, currency) {
  assertSupportedCurrency(currency);
  const precision = CURRENCY_PRECISION[currency];
  const value = typeof amountMinorUnits === 'bigint' ? amountMinorUnits : BigInt(amountMinorUnits);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const divisor = 10n ** BigInt(precision);
  const whole = abs / divisor;
  const fraction = (abs % divisor).toString().padStart(precision, '0');
  const sign = negative ? '-' : '';
  return precision > 0 ? `${sign}${whole}.${fraction}` : `${sign}${whole}`;
}

/** Validates that a value is a well-formed non-negative integer minor-units string (the wire format for BigInt amounts). */
export function isValidMinorUnitsString(value) {
  return typeof value === 'string' && /^\d+$/.test(value);
}

export function assertPositiveMinorUnits(amountMinorUnits, label = 'amount') {
  const value = typeof amountMinorUnits === 'bigint' ? amountMinorUnits : BigInt(amountMinorUnits);
  if (value <= 0n) {
    throw new Error(`${label} must be a positive integer amount`);
  }
  return value;
}

/**
 * Exact-decimal arithmetic helpers (BigInt fractions), used wherever a
 * computation needs a non-integer multiplier (e.g. an FX rate, a
 * percentage spread) applied to a money amount without ever going through
 * a JS floating-point number. A fraction is `{ numerator, denominator }`,
 * both BigInt.
 */
export function parseDecimalToFraction(decimalString) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(decimalString);
  if (!match) throw new Error(`Invalid decimal string: "${decimalString}"`);
  const [, sign, whole, fraction = ''] = match;
  const denominator = 10n ** BigInt(fraction.length);
  const numeratorMagnitude = BigInt(whole) * denominator + BigInt(fraction || '0');
  const numerator = sign === '-' ? -numeratorMagnitude : numeratorMagnitude;
  return { numerator, denominator };
}

export function multiplyFractions(a, b) {
  return { numerator: a.numerator * b.numerator, denominator: a.denominator * b.denominator };
}

/** Floor-divides a BigInt fraction to an integer (used for converting a money amount by a rate — always rounds down, never in the customer's favor by accident, matching a conservative "guaranteed minimum recipient amount" quote semantic). */
export function floorFraction({ numerator, denominator }) {
  if (denominator === 0n) throw new Error('Division by zero');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const quotient = n / d;
  return negative ? -quotient : quotient;
}

/** Formats a BigInt fraction as a fixed-point decimal string (display only — never feed this back into further money math; keep using the fraction/BigInt form for that). */
export function fractionToDecimalString({ numerator, denominator }, decimals = 6) {
  if (denominator === 0n) throw new Error('Division by zero');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const whole = n / d;
  const remainder = n % d;
  const scaled = (remainder * 10n ** BigInt(decimals)) / d;
  const fractionStr = scaled.toString().padStart(decimals, '0');
  return `${negative ? '-' : ''}${whole.toString()}${decimals > 0 ? `.${fractionStr}` : ''}`;
}

export default {
  CURRENCY_PRECISION,
  SUPPORTED_CURRENCIES,
  isSupportedCurrency,
  assertSupportedCurrency,
  toMinorUnits,
  fromMinorUnits,
  isValidMinorUnitsString,
  assertPositiveMinorUnits,
  parseDecimalToFraction,
  multiplyFractions,
  floorFraction,
  fractionToDecimalString,
};
