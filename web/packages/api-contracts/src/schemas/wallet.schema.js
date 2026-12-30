import { z } from 'zod';

/** Integer minor-unit amount, always a decimal-digit string — never a JS number (see packages/financial-core/src/money.js). */
export const minorUnitsStringSchema = z.string().regex(/^\d+$/, 'Amount must be a non-negative integer string (minor units)');

export const currencySchema = z.enum(['SSP', 'KES', 'UGX', 'USD', 'GBP', 'AUD', 'EUR', 'CAD', 'AED']);

export const createWalletRequestSchema = z.object({
  currency: currencySchema,
  label: z.string().trim().min(1).max(60).optional(),
  familyWalletForFamilyId: z.string().optional(), // when creating the family's shared wallet rather than a personal one
});

export const walletLimitsRequestSchema = z.object({
  dailyLimitMinor: minorUnitsStringSchema.nullable().optional(),
  monthlyLimitMinor: minorUnitsStringSchema.nullable().optional(),
});

export const freezeWalletRequestSchema = z.object({
  reason: z.string().trim().min(1).max(200),
});

export const transferRequestSchema = z.object({
  destinationWalletId: z.string().min(1),
  amountMinor: minorUnitsStringSchema,
  memo: z.string().trim().max(200).optional(),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4-6 digits'),
});

export const walletHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.coerce.number().int().positive().optional(),
});

/**
 * "Add/fund money" (mobile brief item 11) — a wallet cash-in/deposit via a
 * bank or mobile-money rail, the inbound counterpart to the existing
 * external-payout (cash-out) path. See
 * api/src/modules/payments/deposit.service.js.
 */
export const depositRequestSchema = z.object({
  amountMinor: minorUnitsStringSchema,
  rail: z.enum(['bank_ssipss', 'mobile_money_momo', 'mobile_money_mgurush']),
});

export default {
  minorUnitsStringSchema,
  currencySchema,
  createWalletRequestSchema,
  walletLimitsRequestSchema,
  freezeWalletRequestSchema,
  transferRequestSchema,
  walletHistoryQuerySchema,
  depositRequestSchema,
};
