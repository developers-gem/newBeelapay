import { z } from 'zod';
import { minorUnitsStringSchema } from './wallet.schema.js';

const pinSchema = z.string().regex(/^\d{4,6}$/, 'PIN must be 4-6 digits');
const positiveMinorSchema = minorUnitsStringSchema.refine((v) => BigInt(v) > 0n, 'Amount must be more than zero');
const cardCurrencySchema = z.enum(['SSP', 'USD']);

export const cardTypeSchema = z.enum(['anaya', 'personal', 'entrepreneurs', 'family']);

export const orderCardRequestSchema = z.object({
  type: cardTypeSchema,
  sourceId: z.string().min(1), // a wallet, a child's savings, or a business — from GET /cards/products
  currency: cardCurrencySchema,
  priceMinor: minorUnitsStringSchema.optional(), // the price the customer was shown; refused if it has changed
  pin: pinSchema,
});

export const cardPinRequestSchema = z.object({ pin: pinSchema });

export const closeCardRequestSchema = z.object({ reason: z.enum(['lost', 'stolen', 'not_needed']) });

export const cardLimitsRequestSchema = z.object({
  dailyLimitMinor: minorUnitsStringSchema,
  monthlyLimitMinor: minorUnitsStringSchema,
  pin: pinSchema,
});

export const cardListQuerySchema = z.object({
  type: cardTypeSchema.optional(),
  status: z.enum(['issued', 'active', 'frozen', 'closed']).optional(),
});

export const adminCardStatusRequestSchema = z.object({
  action: z.enum(['freeze', 'unfreeze', 'close']),
  reason: z.enum(['lost', 'stolen', 'not_needed']).optional(),
});

export const cardTestPurchaseRequestSchema = z.object({
  amountMinor: positiveMinorSchema,
  merchantName: z.string().trim().min(1).max(60),
});

/** A message from the card issuer, once its signature has been checked. */
export const cardEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('purchase'),
    eventId: z.string().min(1).max(100),
    cardToken: z.string().min(1),
    amountMinor: positiveMinorSchema,
    currency: z.string().length(3),
    merchantName: z.string().trim().min(1).max(100),
  }),
  z.object({
    type: z.literal('refund'),
    eventId: z.string().min(1).max(100),
    purchaseEventId: z.string().min(1).max(100),
    cardToken: z.string().min(1),
    amountMinor: positiveMinorSchema,
    currency: z.string().length(3),
  }),
]);

const savingsFields = {
  childName: z.string().trim().min(1).max(40),
  goalName: z.string().trim().min(1).max(40),
  targetMinor: positiveMinorSchema.nullable().optional(),
  targetDate: z.string().date().nullable().optional(),
};

export const createSavingsRequestSchema = z.object({ ...savingsFields, currency: cardCurrencySchema });
export const updateSavingsRequestSchema = z.object(savingsFields).partial();
export const takeOutSavingsRequestSchema = z.object({ amountMinor: positiveMinorSchema, pin: pinSchema });
export const addSavingsMoneyRequestSchema = takeOutSavingsRequestSchema.extend({ sourceWalletId: z.string().min(1) });
export const automaticSavingRequestSchema = addSavingsMoneyRequestSchema.extend({ dayOfMonth: z.number().int().min(1).max(31) });
