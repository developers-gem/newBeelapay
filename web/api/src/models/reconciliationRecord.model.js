import mongoose from 'mongoose';
import { RECONCILIATION_RECORD_STATUS, RECONCILIATION_MATCH_RULE, RECONCILIATION_RESOLUTION_TYPE } from '../constants/reconciliation.js';

const investigationNoteSchema = new mongoose.Schema(
  {
    byUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

/**
 * One line of an imported provider/bank statement, and the outcome of
 * trying to match it against an internal Payment (Module M11). `rawRow`
 * keeps the original parsed fields verbatim (even ones the matching engine
 * ignores) for an investigator to inspect without re-opening the source
 * file. `investigationNotes` is append-only (mirrors AuditEvent's own
 * append-only discipline) — nothing here is ever edited or removed, only
 * added to and finally closed out via `resolution`, which **is** the
 * "resolution history" the brief asks for, record by record; the
 * reconciliation report (reconciliation.service.js#getReconciliationReport)
 * is the aggregate view across all records.
 */
const reconciliationRecordSchema = new mongoose.Schema(
  {
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReconciliationBatch', required: true, index: true },
    source: { type: String, required: true },
    providerName: { type: String, required: true, index: true },

    externalReference: { type: String, required: true, trim: true, index: true },
    amountMinor: { type: String, required: true },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    valueDate: { type: Date, required: true },
    description: { type: String, default: null },
    rawRow: { type: mongoose.Schema.Types.Mixed, default: {} },

    status: { type: String, enum: Object.values(RECONCILIATION_RECORD_STATUS), default: RECONCILIATION_RECORD_STATUS.UNMATCHED, index: true },

    matchedPaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    matchRuleApplied: { type: String, enum: [...Object.values(RECONCILIATION_MATCH_RULE), null], default: null },
    matchConfidence: { type: Number, default: null }, // 0..1
    matchNote: { type: String, default: null }, // why an exception was flagged, or ambiguity details

    investigationNotes: { type: [investigationNoteSchema], default: [] },
    resolution: {
      type: new mongoose.Schema(
        {
          resolutionType: { type: String, enum: Object.values(RECONCILIATION_RESOLUTION_TYPE), required: true },
          note: { type: String, default: null },
          resolvedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          resolvedAt: { type: Date, default: Date.now },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true },
);

reconciliationRecordSchema.index({ providerName: 1, externalReference: 1, amountMinor: 1 });
reconciliationRecordSchema.index({ status: 1, createdAt: -1 });

export const ReconciliationRecord = mongoose.models.ReconciliationRecord || mongoose.model('ReconciliationRecord', reconciliationRecordSchema);
export default ReconciliationRecord;
