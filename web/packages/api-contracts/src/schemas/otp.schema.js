import { z } from 'zod';

export const otpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
  purpose: z.enum(['registration', 'login', 'password_reset', 'pin_reset']),
});

export const otpVerifySchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().length(6, 'Enter the 6-digit code'),
  purpose: z.enum(['registration', 'login']),
  device: z
    .object({
      fingerprint: z.string().optional(),
      name: z.string().optional(),
      platform: z.enum(['web', 'android', 'ios', 'ussd', 'unknown']).optional(),
    })
    .optional(),
});

export const forgotPasswordRequestSchema = z.object({
  phone: z.string().min(8).max(20),
});

export const resetPasswordRequestSchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().length(6),
  newPassword: z.string().min(10).max(128),
});
