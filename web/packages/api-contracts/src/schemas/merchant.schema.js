import { z } from 'zod';
import { minorUnitsStringSchema, currencySchema } from './wallet.schema.js';

export const merchantBusinessTypeSchema = z.enum(['sole_proprietor', 'partnership', 'limited_company', 'ngo', 'other']);
export const merchantBusinessCategorySchema = z.enum([
  'retail',
  'hospitality',
  'transport',
  'utilities',
  'agriculture',
  'services',
  'other',
]);

export const registerMerchantRequestSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  businessType: merchantBusinessTypeSchema,
  businessCategory: merchantBusinessCategorySchema,
  registrationNumber: z.string().trim().max(60).optional(),
  contactPhone: z.string().trim().min(5).max(20),
  contactEmail: z.string().trim().email().optional(),
  address: z.string().trim().max(300).optional(),
});

export const updateMerchantProfileRequestSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  businessCategory: merchantBusinessCategorySchema.optional(),
  contactPhone: z.string().trim().min(5).max(20).optional(),
  contactEmail: z.string().trim().email().optional(),
  address: z.string().trim().max(300).optional(),
});

export const submitMerchantKybRequestSchema = z.object({
  // Capped at a realistic max document count (defense-in-depth against
  // zod resource-exhaustion on unbounded collections, GHSA-mrhx-c7xc-m3w5).
  documentIds: z.array(z.string().min(1).max(100)).min(1).max(20),
});

export const merchantKybDecisionRequestSchema = z.object({
  decision: z.enum(['approve', 'reject', 'request_more_info']),
  note: z.string().trim().max(500).optional(),
});

export const merchantStatusRequestSchema = z.object({
  status: z.enum(['active', 'suspended', 'closed']),
  reason: z.string().trim().max(300).optional(),
});

export const createPaymentRequestSchema = z.object({
  amountMinor: minorUnitsStringSchema.optional(), // omit for an "open" (customer-enters-amount) request
  currency: currencySchema,
  memo: z.string().trim().max(200).optional(),
});

export const createRefundRequestSchema = z.object({
  paymentId: z.string().min(1),
  amountMinor: minorUnitsStringSchema,
  reason: z.string().trim().min(1).max(300),
});

export const refundRequestDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

export const merchantReportQuerySchema = z.object({
  granularity: z.enum(['day', 'month']).default('day'),
  from: z.string().optional(),
  to: z.string().optional(),
});

export default {
  merchantBusinessTypeSchema,
  merchantBusinessCategorySchema,
  registerMerchantRequestSchema,
  updateMerchantProfileRequestSchema,
  submitMerchantKybRequestSchema,
  merchantKybDecisionRequestSchema,
  merchantStatusRequestSchema,
  createPaymentRequestSchema,
  createRefundRequestSchema,
  refundRequestDecisionSchema,
  merchantReportQuerySchema,
};
