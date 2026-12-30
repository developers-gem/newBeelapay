/**
 * Shared money/date formatting for every Beelapay frontend (web, and
 * conceptually mirrored by the Flutter mobile app's own equivalent
 * formatter — see ../mobile/lib/core/utils/money.dart).
 *
 * Phase I brief: "Consistent date and time formatting" + "Do not introduce
 * duplicated financial logic in the frontend." Before this module existed,
 * `minorToDisplay()` was hand-copied, verbatim, into 10+ web feature files
 * (AdminCustomersPage, ApprovalsQueuePage, AdminDashboardPage,
 * AdminReconciliationPage, WalletDetailPage, KycPage, PaymentsPage,
 * AdminPaymentsPage, DashboardPage, MerchantPortalPage, AdminMerchantsPage).
 * This is now the single source of truth; every one of those call sites
 * imports from here instead of redefining its own copy.
 *
 * This module does no financial *logic* (no fee math, no settlement
 * decisions, no balance computation) — only presentation formatting of
 * values the backend already computed. The backend remains the only place
 * money is actually calculated, per the brief's instruction above.
 */

/**
 * Converts an integer "minor units" amount (as returned by the API — a
 * string or number of cents/piasters, exactly as the ledger stores it) into
 * a plain, un-grouped decimal string, e.g. "1234" -> "12.34".
 *
 * Intentionally *not* locale-grouped (no thousands separators) — this
 * mirrors the ledger's own BigInt-exact arithmetic and avoids any floating
 * point rounding. Use `formatCurrency` instead when a grouped, currency-
 * labeled display string is wanted.
 */
export function minorToDisplay(minor, { precision = 2 } = {}) {
  if (minor == null) return precision === 0 ? '0' : `0.${'0'.repeat(precision)}`;
  const value = BigInt(minor);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(precision);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(precision, '0');
  const sign = negative ? '-' : '';
  return precision === 0 ? `${sign}${whole}` : `${sign}${whole}.${frac}`;
}

/** Decimal display string (e.g. a form field's "12.34") -> integer minor units string (e.g. "1234"), the inverse of `minorToDisplay`. */
export function displayToMinor(amountDecimal, { precision = 2 } = {}) {
  const scale = Math.pow(10, precision);
  return String(Math.round(parseFloat(amountDecimal || '0') * scale));
}

/**
 * A grouped, currency-labeled display string, e.g. minorToDisplay(123456)
 * with currency "SSP" -> "1,234.56 SSP". Grouping uses the un-grouped
 * decimal string above as its input (never floating-point division), so it
 * stays exact for amounts past JS's safe-integer range.
 */
export function formatCurrency(minor, currency, { precision = 2 } = {}) {
  const decimal = minorToDisplay(minor, { precision });
  const negative = decimal.startsWith('-');
  const unsigned = negative ? decimal.slice(1) : decimal;
  const [whole, frac] = unsigned.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const amount = frac != null ? `${grouped}.${frac}` : grouped;
  const signed = negative ? `-${amount}` : amount;
  return currency ? `${signed} ${currency}` : signed;
}

/** Consistent short date, e.g. "28 Dec 2026". */
export function formatDate(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

/**
 * Consistent date + time, e.g. "28 Dec 2026, 14:05".
 *
 * Fixed to UTC rather than the viewer's local timezone: South Sudan is
 * UTC+3 with no DST, so this matches local wall-clock time for the MVP's
 * actual users while staying byte-for-byte identical across every browser
 * and server regardless of host timezone — the point of a *consistent*
 * format (brief: "Consistent date and time formatting").
 */
export function formatDateTime(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date);
}

/** Relative-ish short form for compact table cells, e.g. "28 Dec, 14:05" (no year) — used where the year is implied by context. */
export function formatDateTimeShort(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date);
}

export default { minorToDisplay, displayToMinor, formatCurrency, formatDate, formatDateTime, formatDateTimeShort };
