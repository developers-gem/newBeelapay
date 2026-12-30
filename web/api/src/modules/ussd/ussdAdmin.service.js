import { UssdSession } from '../../models/ussdSession.model.js';

/** Admin USSD session monitoring (Module M09) — lets support/ops see active and recently-ended sessions, their current step and status, for troubleshooting a customer's stuck dial-in without needing database access. */
export async function listSessions({ status, phoneNumber, limit = 50 } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (phoneNumber) filter.phoneNumber = phoneNumber;
  const sessions = await UssdSession.find(filter);
  return sessions
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, Number(limit) || 50)
    .map((s) => ({
      id: s.id,
      sessionId: s.sessionId,
      phoneNumber: s.phoneNumber,
      userId: s.userId ? String(s.userId) : null,
      status: s.status,
      flow: s.flow,
      step: s.step,
      retryCount: s.retryCount,
      expiresAt: s.expiresAt,
      completedAt: s.completedAt,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
}

export default { listSessions };
