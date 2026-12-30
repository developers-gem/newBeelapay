import { z } from 'zod';

const pinString = z
  .string()
  .regex(/^\d{4,6}$/, 'PIN must be 4-6 digits');

export const createPinRequestSchema = z.object({
  pin: pinString,
  // Replacing an existing PIN needs one of these — see pin.service.js#setPin.
  currentPin: pinString.optional(),
  resetCode: z.string().length(6).optional(),
});

export const verifyPinRequestSchema = z.object({
  pin: pinString,
});
