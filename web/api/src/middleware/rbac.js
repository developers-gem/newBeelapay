import { ApiError } from '../utils/ApiError.js';

/**
 * Declarative RBAC gate: a route lists the role(s) permitted to call it, and
 * this middleware enforces it against req.user.roles (populated by
 * requireAuth). This mirrors the single-policy-table discipline described in
 * 05_Security_Compliance_Roles_Permissions.md Part B.3 — permissions are
 * meant to live in one declared place, not scattered inline role checks.
 *
 * Foundations-phase scope: role *names* only. The full fine-grained
 * permission matrix (per-action, per-record-ownership checks) is applied at
 * the service layer as each business module is implemented.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const userRoles = req.user?.roles || [];
    const isAllowed = userRoles.some((role) => allowedRoles.includes(role));

    if (!isAllowed) {
      return next(ApiError.forbidden('You do not have permission to perform this action'));
    }
    next();
  };
}

export default requireRole;
