import { z } from 'zod';

/**
 * Auth-domain Zod schemas. Shared between the API (request validation) and,
 * potentially, the web client (form validation) so the two never drift.
 *
 * NOTE (scope): these validate shape only. They do not implement business
 * rules like password strength policy finalization or KYC-tier gating —
 * those belong to the modules described in 02_MVP_Functional_Specification.md
 * and are out of scope for this foundations phase.
 */

export const registerRequestSchema = z.object({
  phone: z
    .string()
    .min(8, 'Phone number is too short')
    .max(20, 'Phone number is too long')
    .regex(/^\+?[0-9]+$/, 'Phone must contain only digits and an optional leading +'),
  legalName: z.string().min(2).max(120),
  // An empty box on the form means "no email", not a wrong one.
  email: z.preprocess((v) => (v === '' ? undefined : v), z.string().email().optional()),
  residenceCountry: z.string().length(2, 'Use an ISO 3166-1 alpha-2 country code'),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(128),
});

const deviceInfoSchema = z.object({
  fingerprint: z.string().optional(),
  name: z.string().optional(),
  platform: z.enum(['web', 'android', 'ios', 'ussd', 'unknown']).optional(),
});

export const loginRequestSchema = z.object({
  phone: z.string().min(8).max(20),
  password: z.string().min(1, 'Password is required'),
  device: deviceInfoSchema.optional(),
});

export const refreshRequestSchema = z.object({
  refreshToken: z.string().min(10),
});

export const authTokensResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int().positive(),
});

export const meResponseSchema = z.object({
  id: z.string(),
  phone: z.string(),
  legalName: z.string(),
  email: z.string().email().optional(),
  residenceCountry: z.string().length(2),
  kycTier: z.enum(['TIER_0', 'TIER_1']),
  status: z.enum(['pending', 'active', 'restricted', 'suspended', 'closed']),
  roles: z.array(z.string()),
});
