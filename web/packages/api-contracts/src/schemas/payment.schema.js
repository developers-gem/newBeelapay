import { z } from 'zod';
import { minorUnitsStringSchema, currencySchema } from './wallet.schema.js';

export const beneficiaryTypeSchema = z.enum(['internal', 'bank_ssipss', 'mobile_money_momo', 'mobile_money_mgurush']);

export const createBeneficiaryRequestSchema = z.object({
  type: beneficiaryTypeSchema,
  label: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(1).optional(),
  accountRef: z.string().trim().min(1).optional(),
  bankCode: z.string().trim().min(1).optional(),
  currency: currencySchema,
});

export const paymentTypeSchema = z.enum(['wallet_transfer', 'p2p_transfer', 'external_payout', 'merchant_payment']);

export const initiatePaymentRequestSchema = z.object({
  type: paymentTypeSchema,
  sourceWalletId: z.string().min(1),
  destinationWalletId: z.string().min(1).optional(),
  beneficiaryId: z.string().min(1).optional(),
  // M08: required for type=merchant_payment instead of destinationWalletId/
  // beneficiaryId — resolves both the merchant and, for a fixed-amount
  // request, the amount/currency (see payment.service.js#initiatePayment).
  merchantPaymentRequestId: z.string().min(1).optional(),
  // Optional for an "open" merchant payment request (no fixed amount); the
  // service layer still requires it in that one case.
  amountMinor: minorUnitsStringSchema.optional(),
  currency: currencySchema.optional(),
  memo: z.string().trim().max(200).optional(),
}).superRefine((data, ctx) => {
  if (data.type === 'merchant_payment') {
    if (!data.merchantPaymentRequestId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['merchantPaymentRequestId'], message: 'merchantPaymentRequestId is required for type=merchant_payment' });
    }
  } else if (!data.amountMinor || !data.currency) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amountMinor'], message: 'amountMinor and currency are required for this payment type' });
  }
});

export const confirmPaymentRequestSchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4-6 digits'),
});

export const complianceDecisionRequestSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

export const reversePaymentRequestSchema = z.object({
  reason: z.string().trim().min(1).max(200),
});

export const refundPaymentRequestSchema = z.object({
  amountMinor: minorUnitsStringSchema.optional(),
  reason: z.string().trim().min(1).max(200),
});

export const manualResolvePaymentRequestSchema = z.object({
  outcome: z.enum(['success', 'failure']),
  note: z.string().trim().max(500).optional(),
});

export const deadLetterRecoveryRequestSchema = z.object({
  action: z.enum(['retry', 'resolve', 'discard']),
  note: z.string().trim().max(500).optional(),
});

/** Capped so a slip of the keyboard can't charge customers a fortune. */
const chargeSchema = z.string().regex(/^(0|[1-9]\d{0,8})$/, 'Must be a whole number of minor units, up to 9 digits');

export const providerConfigRequestSchema = z.object({
  mode: z.enum(['success', 'failure', 'timeout', 'delayed', 'duplicate_callback', 'invalid_callback', 'outage']),
  delayMs: z.coerce.number().int().min(0).max(60000).optional(),
  chargeMinor: z.object({ SSP: chargeSchema, USD: chargeSchema }).partial().strict().optional(),
});

export const paymentListQuerySchema = z.object({
  status: z
    .enum([
      'initiated',
      'validated',
      'authorized',
      'processing',
      'posted',
      'settled',
      'pending',
      'failed',
      'reversed',
      'refunded',
      'rejected',
      'under_review',
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export default {
  beneficiaryTypeSchema,
  createBeneficiaryRequestSchema,
  paymentTypeSchema,
  initiatePaymentRequestSchema,
  confirmPaymentRequestSchema,
  complianceDecisionRequestSchema,
  reversePaymentRequestSchema,
  refundPaymentRequestSchema,
  manualResolvePaymentRequestSchema,
  deadLetterRecoveryRequestSchema,
  providerConfigRequestSchema,
  paymentListQuerySchema,
};
