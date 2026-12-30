/**
 * The 10 roles named in the identity/KYC module brief, plus two added for
 * Module M10 (Admin Operations Platform & Access Control): FINANCE_APPROVER
 * (the "checker" half of maker-checker — see approval.service.js) and
 * MERCHANT_OPERATOR (a dedicated admin role for merchant-application
 * review/merchant management, distinct from the `merchant` role itself,
 * which is a *business owner* logging into their own merchant portal, not
 * an internal Beelapay staff role). Kept as a single, declared list so
 * every RBAC check (requireRole) and the permission matrix documented in
 * 05_Security_Compliance_Roles_Permissions.md,
 * documentation/10_M01_M02_Identity_KYC_Implementation.md and
 * documentation/15_M10_M11_Admin_Operations_Access_Control_Implementation.md
 * reference the same source of truth.
 */
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  MASTER: 'master',
  ATTACHED: 'attached',
  MERCHANT: 'merchant',
  AGENT: 'agent',
  SUPPORT: 'support',
  COMPLIANCE: 'compliance',
  FINANCE_OPERATOR: 'finance_operator',
  FINANCE_APPROVER: 'finance_approver',
  MERCHANT_OPERATOR: 'merchant_operator',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
});

export const ALL_ROLES = Object.values(ROLES);

/**
 * The 7 named admin-portal roles from the M10 brief (Access Control), as
 * opposed to the customer-facing roles (customer/master/attached/merchant/
 * agent) above them. This is purely a documentation/grouping aid — every
 * RBAC check still uses the specific role-group constants below.
 */
export const ADMIN_PORTAL_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN, // "System administrator"
  ROLES.FINANCE_OPERATOR,
  ROLES.FINANCE_APPROVER,
  ROLES.COMPLIANCE, // "Compliance officer"
  ROLES.SUPPORT, // "Customer support"
  ROLES.MERCHANT_OPERATOR,
];

export const isStaff = (roles = []) => roles.some((r) => ADMIN_PORTAL_ROLES.includes(r));

/** Roles permitted to review/decide a customer's KYC case (compliance workflow). */
export const KYC_REVIEWER_ROLES = [ROLES.COMPLIANCE, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/**
 * Roles permitted to review/decide a *merchant's* KYB case and manage
 * merchant applications generally (Module M08/M10 "Merchant Management").
 * Compliance officers retain this authority too (KYB is still a compliance
 * review at heart), with merchant_operator added as the dedicated role for
 * day-to-day merchant-application handling.
 */
export const MERCHANT_REVIEWER_ROLES = [ROLES.COMPLIANCE, ROLES.MERCHANT_OPERATOR, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/** Who can add staff, give and remove roles, and change any staff member's account. */
export const STAFF_MANAGER_ROLES = [ROLES.SUPER_ADMIN];

/** Roles permitted to change a customer's account status. Staff accounts need STAFF_MANAGER_ROLES (admin.service.js). */
export const ACCOUNT_STATUS_MANAGER_ROLES = [ROLES.SUPPORT, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/** Roles permitted to view ledger/account inspection screens and admin dashboards (read-only). */
export const LEDGER_VIEWER_ROLES = [ROLES.FINANCE_OPERATOR, ROLES.FINANCE_APPROVER, ROLES.COMPLIANCE, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/**
 * Roles permitted to *initiate* ("the maker") a controlled financial
 * operation (reversal, refund, wallet freeze/unfreeze override) — for the
 * sensitive subset of these listed in constants/approvals.js, initiating
 * only ever creates a pending ApprovalRequest; it never executes the
 * operation directly. See approval.service.js.
 */
export const FINANCE_OPERATOR_ROLES = [ROLES.FINANCE_OPERATOR, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/**
 * Roles permitted to *decide* ("the checker") a pending ApprovalRequest.
 * admin/super_admin can also act as checker (full-trust roles, as
 * established since the identity/KYC foundations phase), but
 * approval.service.js's own maker!=checker rule still blocks anyone —
 * admin/super_admin included — from approving their own request.
 */
export const FINANCE_APPROVER_ROLES = [ROLES.FINANCE_APPROVER, ROLES.ADMIN, ROLES.SUPER_ADMIN];

/**
 * Roles permitted to view the system-wide audit log (Module M10 Admin
 * Operations Platform brief: "Audit logs"), as opposed to a single
 * customer's own audit history (which the broader LEDGER_VIEWER_ROLES /
 * ACCOUNT_STATUS_MANAGER_ROLES set can already see via
 * GET /admin/customers/:userId/audit-history). The system-wide view spans
 * every actor and entity, so it is kept to the same compliance-oriented
 * roles as KYC document review.
 */
export const AUDIT_VIEWER_ROLES = [ROLES.COMPLIANCE, ROLES.ADMIN, ROLES.SUPER_ADMIN];

export default ROLES;
