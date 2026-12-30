import { AuditEvent } from '../models/auditEvent.model.js';
import { requestStore } from '../middleware/requestStore.js';
import { logger } from '../config/logger.js';

/**
 * Single entry point for writing audit events, so "every sensitive action
 * is audited" (brief's security requirements) is enforced by habit at one
 * call site rather than scattered ad hoc logging. Failing to write an audit
 * record must never fail the user-facing request, so errors here are
 * caught and logged, not thrown.
 *
 * The IP address and the actor's roles come from the current request unless given.
 */
export async function recordAudit({
  actor,
  action,
  entityType,
  entityId,
  correlationId,
  before = null,
  after = null,
  ipAddress = null,
  approval = null,
}) {
  const request = requestStore.getStore();
  const actorId = actor?.sub || actor?.id || null;
  const requestRoles = actorId && String(actorId) === String(request?.user?.sub) ? request.user.roles : [];
  try {
    await AuditEvent.create({
      actorId,
      actorRoles: actor?.roles || requestRoles,
      action,
      entityType,
      entityId: String(entityId),
      correlationId,
      before,
      after,
      ipAddress: ipAddress || request?.ip || null,
      approval,
    });
  } catch (err) {
    logger.error({ err, action, entityType, entityId }, 'Failed to write audit event');
  }
}

export default recordAudit;
