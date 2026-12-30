import { ROLES } from '../constants/roles.js';

/**
 * Field-level masking for customer PII/financial data (Module M10 brief:
 * "Ensure sensitive financial and identity data is masked according to
 * permissions."). A single, declared policy table — mirrors the RBAC
 * discipline in middleware/rbac.js: masking rules live in one place, not
 * scattered inline `if (role...)` checks across every admin view.
 *
 * Roles that see a field UNMASKED are listed explicitly; everyone else
 * (any other role with access to the screen at all) sees the masked form.
 * `ADMIN`/`SUPER_ADMIN` can always see everything unmasked — the same
 * full-trust precedent already established for every other permission
 * table in this codebase (KYC_REVIEWER_ROLES, FINANCE_OPERATOR_ROLES, etc).
 */
const FULL_TRUST_ROLES = [ROLES.ADMIN, ROLES.SUPER_ADMIN];

const FIELD_POLICY = {
  // Identity (brief: "Review customer documents with restricted access").
  phone: [ROLES.COMPLIANCE, ROLES.SUPPORT, ROLES.MERCHANT_OPERATOR],
  email: [ROLES.COMPLIANCE, ROLES.SUPPORT],
  legalName: [ROLES.COMPLIANCE, ROLES.SUPPORT, ROLES.FINANCE_OPERATOR, ROLES.FINANCE_APPROVER, ROLES.MERCHANT_OPERATOR],
  documentNumber: [ROLES.COMPLIANCE], // the only role that actually needs the raw national-ID/passport number
  // Financial.
  walletId: [ROLES.FINANCE_OPERATOR, ROLES.FINANCE_APPROVER, ROLES.COMPLIANCE, ROLES.SUPPORT, ROLES.MERCHANT_OPERATOR],
  accountNumber: [ROLES.FINANCE_OPERATOR, ROLES.FINANCE_APPROVER], // external bank/mobile-money account numbers on a statement/payout
};

function hasAnyRole(actorRoles, allowedRoles) {
  return actorRoles.some((r) => allowedRoles.includes(r));
}

function canSeeUnmasked(field, actorRoles) {
  if (hasAnyRole(actorRoles, FULL_TRUST_ROLES)) return true;
  const allowed = FIELD_POLICY[field];
  if (!allowed) return true; // undeclared fields are not masked by this utility (e.g. ids, statuses, amounts in aggregate)
  return hasAnyRole(actorRoles, allowed);
}

/** Phone: keeps the last 3 digits — '+211 9XX XXX 789' -> '*******789'. */
export function maskPhone(phone) {
  if (!phone) return phone;
  const digits = String(phone);
  if (digits.length <= 3) return '*'.repeat(digits.length);
  return '*'.repeat(digits.length - 3) + digits.slice(-3);
}

/** Email: keeps the first character of the local part and the full domain — 'john.doe@example.com' -> 'j*******@example.com'. */
export function maskEmail(email) {
  if (!email) return email;
  const [local, domain] = String(email).split('@');
  if (!domain) return '*'.repeat(String(email).length);
  const maskedLocal = local.length <= 1 ? '*' : local[0] + '*'.repeat(local.length - 1);
  return `${maskedLocal}@${domain}`;
}

/** A free-text name: first name kept, surname(s) masked — 'Nyandeng Deng Malek' -> 'Nyandeng *** *****'. */
export function maskName(name) {
  if (!name) return name;
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return [parts[0], ...parts.slice(1).map((p) => '*'.repeat(p.length))].join(' ');
}

/** A generic identifier/account number: keeps the last 4 characters. */
export function maskIdentifier(value) {
  if (!value) return value;
  const str = String(value);
  if (str.length <= 4) return '*'.repeat(str.length);
  return '*'.repeat(str.length - 4) + str.slice(-4);
}

const MASKERS = {
  phone: maskPhone,
  email: maskEmail,
  legalName: maskName,
  documentNumber: maskIdentifier,
  walletId: maskIdentifier,
  accountNumber: maskIdentifier,
};

/**
 * Applies the field policy to a plain object, given the caller's roles.
 * Returns a shallow copy — never mutates the input. Fields not present on
 * `obj` are ignored (so the same call works across slightly different
 * serializer shapes).
 */
export function maskForRole(obj, actorRoles = []) {
  if (!obj || typeof obj !== 'object') return obj;
  const result = { ...obj };
  for (const field of Object.keys(MASKERS)) {
    if (field in result && result[field] != null && !canSeeUnmasked(field, actorRoles)) {
      result[field] = MASKERS[field](result[field]);
    }
  }
  return result;
}

export default { maskPhone, maskEmail, maskName, maskIdentifier, maskForRole, FIELD_POLICY };
