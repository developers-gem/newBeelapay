import { z } from 'zod';

export const kycSubmitRequestSchema = z.object({
  // Capped at a realistic max document count (defense-in-depth against
  // zod resource-exhaustion on unbounded collections, GHSA-mrhx-c7xc-m3w5).
  documentIds: z.array(z.string().min(1).max(100)).min(1, 'At least one uploaded document is required').max(20),
});

export const kycDecisionRequestSchema = z.object({
  status: z.enum([
    'under_review',
    'additional_info_required',
    'approved',
    'rejected',
    'suspended',
  ]),
  note: z.string().max(2000).optional(),
});

export const accountStatusRequestSchema = z.object({
  status: z.enum(['active', 'restricted', 'suspended', 'closed']),
  reason: z.string().min(3).max(500),
});
