import { User } from '../../models/user.model.js';
import { RefreshToken } from '../../models/refreshToken.model.js';
import { STAFF_MANAGER_ROLES, isStaff } from '../../constants/roles.js';
import { ACCOUNT_STATUS } from '../../constants/status.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';

/**
 * Account-status management (brief item 12), restricted to
 * ACCOUNT_STATUS_MANAGER_ROLES at the route layer (rbac.js). A staff member's
 * account can only be changed by a super admin, and nobody can change their own.
 */
export async function changeAccountStatus({ userId, status, reason, actorId, actorRoles }, ctx = {}) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');

  if (String(user.id) === String(actorId)) throw ApiError.forbidden('You can’t change the status of your own account.');
  if (isStaff(user.roles) && !actorRoles.some((r) => STAFF_MANAGER_ROLES.includes(r))) {
    throw ApiError.forbidden('Only a super admin can change a staff member’s account.');
  }

  const before = user.status;
  user.status = status;
  await user.save();

  // Sign the customer out everywhere; access tokens already issued are
  // refused by requireAuth's live status check.
  if (status !== ACCOUNT_STATUS.ACTIVE) {
    await RefreshToken.updateMany(
      { userId: user.id, revoked: false },
      { $set: { revoked: true, revokedReason: 'account_status_changed' } },
    );
  }

  await recordAudit({
    actor: { sub: actorId, roles: actorRoles },
    action: 'admin.account_status.changed',
    entityType: 'User',
    entityId: userId,
    correlationId: ctx.correlationId,
    before: { status: before },
    after: { status, reason },
  });

  return { id: user.id, status: user.status };
}

export default { changeAccountStatus };
