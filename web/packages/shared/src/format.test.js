import { describe, it, expect } from 'vitest';
import { minorToDisplay, displayToMinor, formatCurrency, formatDate, formatDateTime } from './format.js';

describe('minorToDisplay', () => {
  it('formats integer minor units as a decimal string', () => {
    expect(minorToDisplay(123456)).toBe('1234.56');
    expect(minorToDisplay('100')).toBe('1.00');
    expect(minorToDisplay(5)).toBe('0.05');
    expect(minorToDisplay(0)).toBe('0.00');
  });

  it('defaults a missing amount to zero', () => {
    expect(minorToDisplay(null)).toBe('0.00');
    expect(minorToDisplay(undefined)).toBe('0.00');
  });

  it('supports zero-precision currencies', () => {
    expect(minorToDisplay(123, { precision: 0 })).toBe('123');
    expect(minorToDisplay(null, { precision: 0 })).toBe('0');
  });

  it('formats negative amounts with a leading minus sign', () => {
    expect(minorToDisplay(-500)).toBe('-5.00');
  });

  it('stays exact past JS safe-integer range (BigInt, never floating point)', () => {
    expect(minorToDisplay('900719925474099100')).toBe('9007199254740991.00');
  });
});

describe('displayToMinor', () => {
  it('is the inverse of minorToDisplay for ordinary amounts', () => {
    expect(displayToMinor('1234.56')).toBe('123456');
    expect(displayToMinor('0.05')).toBe('5');
    expect(displayToMinor('')).toBe('0');
  });
});

describe('formatCurrency', () => {
  it('groups thousands and appends the currency code', () => {
    expect(formatCurrency(123456789, 'SSP')).toBe('1,234,567.89 SSP');
    expect(formatCurrency(100, 'USD')).toBe('1.00 USD');
  });

  it('omits the currency suffix when none is given', () => {
    expect(formatCurrency(100)).toBe('1.00');
  });

  it('groups negative amounts correctly', () => {
    expect(formatCurrency(-123456789, 'SSP')).toBe('-1,234,567.89 SSP');
  });
});

describe('formatDate / formatDateTime', () => {
  it('formats a known instant consistently', () => {
    const d = new Date('2026-12-28T14:05:00.000Z');
    expect(formatDate(d)).toBe('28 Dec 2026');
    expect(formatDateTime(d)).toBe('28 Dec 2026, 14:05');
  });

  it('returns an em dash placeholder for a missing or invalid value', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
  });
});
