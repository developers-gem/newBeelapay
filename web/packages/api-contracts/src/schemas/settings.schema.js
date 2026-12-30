import { z } from 'zod';

const minorUnits = z.string().regex(/^(0|[1-9]\d{0,11})$/, 'Must be a whole number of minor units');
// Up to 20% a year, so a slip such as 300 for 3 is refused.
const yearlyRateBps = z.number().int().min(0).max(2000);

const bankSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9_-]{2,20}$/, 'Use 2 to 20 capital letters or numbers'),
  name: z.string().trim().min(2).max(80),
  active: z.boolean().default(true),
});

/** What staff can change under System configuration. Only what is sent changes. */
export const platformSettingsRequestSchema = z
  .object({
    cardPriceMinor: z.object({ SSP: minorUnits, USD: minorUnits }).partial().strict(),
    savingsInterestBps: z.object({ SSP: yearlyRateBps, USD: yearlyRateBps }).partial().strict(),
    banks: z
      .array(bankSchema)
      .min(1)
      .max(100)
      .refine((banks) => new Set(banks.map((b) => b.code)).size === banks.length, 'Each bank needs its own code'),
  })
  .partial()
  .strict();
