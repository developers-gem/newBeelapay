import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/user.model.js';
import { requestStore } from './requestStore.js';
import { ACCOUNT_STATUS } from '../constants/status.js';

/**
 * Verifies a short-lived JWT access token from the Authorization header and
 * attaches the decoded principal to req.user, provided the account is still active. This is the coarse,
 * route-level RBAC gate described in
 * 05_Security_Compliance_Roles_Permissions.md Part A.2; see rbac.js for the
 * declarative permission-matrix layer.
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch (_err) {
    return next(ApiError.unauthorized('Invalid or expired access token'));
  }

  try {
    // The token's own `status` claim is only as fresh as its issue time, so
    // the live record decides: suspending an account, or changing its roles,
    // takes effect on the very next request rather than when the token expires.
    const user = await User.findById(payload.sub);
    if (user?.status !== ACCOUNT_STATUS.ACTIVE) {
      return next(new ApiError(401, 'ACCOUNT_NOT_ACTIVE', 'This account is not active. Please contact support.'));
    }
    req.user = { ...payload, roles: [...(user.roles || [])] };
  } catch (err) {
    return next(err);
  }

  const store = requestStore.getStore();
  if (store) store.user = req.user;
  return next();
}

export default requireAuth;
