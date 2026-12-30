import { z } from 'zod';
import { minorUnitsStringSchema, currencySchema } from './wallet.schema.js';

export const createFxQuoteRequestSchema = z.object({
  sourceCurrency: currencySchema,
  targetCurrency: currencySchema,
  sourceAmountMinor: minorUnitsStringSchema,
});

export const convertFxQuoteRequestSchema = z.object({
  sourceWalletId: z.string().min(1),
  targetWalletId: z.string().min(1),
});

export default {
  createFxQuoteRequestSchema,
  convertFxQuoteRequestSchema,
};
