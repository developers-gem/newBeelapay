import mongoose from 'mongoose';

/**
 * Generic, append-only audit trail for identity/auth/KYC actions, per
 * 05_Security_Compliance_Roles_Permissions.md Part A.4. No update/delete
 * API is ever exposed for this collection — see utils/audit.js, the only
 * writer.
 */
const auditEventSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    actorRoles: { type: [String], default: [] },
    action: { type: String, required: true }, // e.g. 'auth.login.success', 'kyc.decision.approved'
    entityType: { type: String, required: true }, // 'User' | 'KycCase' | 'Device' | ...
    entityId: { type: String, required: true },
    correlationId: { type: String, required: true, index: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    // Module M10 (Audit): "IP address where available" — the connecting
    // client IP of the request that performed this action, captured by
    // Express's own req.ip. Null for a system-initiated action with no
    // originating request (e.g. an unref'd timer callback).
    ipAddress: { type: String, default: null },
    // Module M10 (Audit): "Approval details" — set only on an audit event
    // that records the *outcome* of a maker-checker ApprovalRequest (see
    // approval.service.js), never on the request-creation event itself.
    // Lets a reviewer see, from the audit trail alone and without a second
    // lookup, who checked a sensitive action and when, distinct from who
    // performed it.
    approval: {
      type: new mongoose.Schema(
        {
          approvalRequestId: { type: String, required: true },
          decision: { type: String, enum: ['approved', 'rejected'], required: true },
          decidedByUserId: { type: String, default: null },
          decidedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

auditEventSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditEventSchema.index({ actorId: 1, createdAt: -1 });
auditEventSchema.index({ createdAt: -1 });

export const AuditEvent = mongoose.models.AuditEvent || mongoose.model('AuditEvent', auditEventSchema);
export default AuditEvent;
