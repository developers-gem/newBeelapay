import { z } from 'zod';

export const ENQUIRY_TOPICS = ['early_access', 'personal', 'business', 'card', 'savings', 'support', 'other'];
export const ENQUIRY_STATUSES = ['new', 'handled'];

const optionalText = (schema) => z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional());

/** Public website contact form. A reply is only possible with a phone number or an email address, so one is required. */
export const enquiryRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(120),
    email: optionalText(z.string().trim().email('Enter a valid email address').max(200)),
    phone: optionalText(z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number')),
    topic: z.enum(ENQUIRY_TOPICS),
    message: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(2000),
    // Honeypot: hidden on the form, so only a bot fills it in.
    companyWebsite: z.string().max(200).optional(),
  })
  .refine((v) => v.email || v.phone, { message: 'Enter an email address or a phone number so we can reply', path: ['email'] });

export const enquiryListQuerySchema = z.object({
  status: z.enum(ENQUIRY_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const enquiryUpdateSchema = z.object({ status: z.enum(ENQUIRY_STATUSES) });
