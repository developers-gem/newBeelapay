import { z } from 'zod';

export const updateProfileRequestSchema = z
  .object({
    legalName: z.string().min(2).max(120).optional(),
    email: z.string().email().optional(),
    preferredLanguage: z.string().min(2).max(10).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'At least one field is required' });

export const consentUpdateRequestSchema = z.object({
  type: z.enum([
    'kyc_data_processing',
    'credit_data_sharing',
    'marketing_communications',
    'open_finance_partner_sharing',
  ]),
  granted: z.boolean(),
});

export const logoutRequestSchema = z.object({
  refreshToken: z.string().min(10),
});
