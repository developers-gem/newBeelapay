import { z } from 'zod';
import { registerRequestSchema } from './auth.schema.js';

/** The roles that open the administration area. Only a super admin can give them. */
export const STAFF_ROLES = ['super_admin', 'admin', 'finance_operator', 'finance_approver', 'compliance', 'support', 'merchant_operator'];

const rolesSchema = z.array(z.enum(STAFF_ROLES)).max(STAFF_ROLES.length).transform((roles) => [...new Set(roles)]);

export const staffCreateRequestSchema = registerRequestSchema
  .pick({ phone: true, legalName: true, email: true })
  .extend({ roles: rolesSchema.refine((roles) => roles.length > 0, 'Choose at least one role') });

/** An empty list takes staff access away. */
export const staffRolesRequestSchema = z.object({ roles: rolesSchema });

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: registerRequestSchema.shape.password,
});

/** `type` splits everyone into customers and staff; the rest narrow it further. */
export const userListQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  type: z.enum(['customer', 'staff']).optional(),
  status: z.enum(['pending', 'active', 'restricted', 'suspended', 'closed']).optional(),
  kycStatus: z.string().max(40).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const ACTIVITY_CATEGORIES = ['sign_in', 'money', 'identity', 'staff'];

export const activityQuerySchema = z.object({
  /** Everything this person did, and everything done to their account. */
  userId: z.string().max(100).optional(),
  actorId: z.string().max(100).optional(),
  category: z.enum(ACTIVITY_CATEGORIES).optional(),
  entityType: z.string().max(60).optional(),
  entityId: z.string().max(100).optional(),
  action: z.string().max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
