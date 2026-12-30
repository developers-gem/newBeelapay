import { z } from 'zod';
import { minorUnitsStringSchema, currencySchema } from './wallet.schema.js';

export const createFamilyRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
});

export const createInvitationRequestSchema = z.object({
  phone: z.string().trim().min(6).max(20),
});

export const acceptInvitationRequestSchema = z.object({
  token: z.string().min(1),
});

export const memberLimitSchema = z.object({
  currency: currencySchema,
  dailyLimitMinor: minorUnitsStringSchema.nullable().optional(),
  monthlyLimitMinor: minorUnitsStringSchema.nullable().optional(),
});

export const updateMemberPermissionsRequestSchema = z.object({
  // Bounded against CVE-class zod resource-exhaustion issues on unbounded
  // client-supplied collections (GHSA-mrhx-c7xc-m3w5) — these arrays have a
  // small natural cardinality in practice, so a generous but explicit cap
  // costs nothing legitimate while removing the unbounded-array attack shape.
  sharedWalletPermissions: z.array(z.enum(['view', 'initiate_transaction', 'approve_transaction'])).max(10).optional(),
  limits: z.array(memberLimitSchema).max(20).optional(),
  restrictedTransactionTypes: z.array(z.string().max(50)).max(20).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export default {
  createFamilyRequestSchema,
  createInvitationRequestSchema,
  acceptInvitationRequestSchema,
  memberLimitSchema,
  updateMemberPermissionsRequestSchema,
};
