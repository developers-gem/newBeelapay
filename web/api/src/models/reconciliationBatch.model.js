import mongoose from 'mongoose';
import { RECONCILIATION_SOURCE, RECONCILIATION_BATCH_STATUS } from '../constants/reconciliation.js';

/**
 * One imported provider or bank statement (Module M11). `checksum` is a
 * SHA-256 hash of the raw statement content, checked against every
 * previously-imported batch from the same source/provider before parsing —
 * "Duplicate statement detection" (brief), so re-uploading the same file
 * (or an aggregator accidentally re-sending it) never double-counts a
 * day's transactions.
 */
const reconciliationBatchSchema = new mongoose.Schema(
  {
    source: { type: String, enum: Object.values(RECONCILIATION_SOURCE), required: true, index: true },
    providerName: { type: String, required: true, trim: true, index: true }, // e.g. 'mobile_money_mgurush', 'bank_ssipss'
    fileName: { type: String, required: true, trim: true },
    checksum: { type: String, required: true, index: true },

    importedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    correlationId: { type: String, required: true },

    status: { type: String, enum: Object.values(RECONCILIATION_BATCH_STATUS), default: RECONCILIATION_BATCH_STATUS.PROCESSING },
    errorMessage: { type: String, default: null },

    rowCount: { type: Number, default: 0 },
    matchedCount: { type: Number, default: 0 },
    unmatchedCount: { type: Number, default: 0 },
    exceptionCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

reconciliationBatchSchema.index({ source: 1, providerName: 1, checksum: 1 });

export const ReconciliationBatch = mongoose.models.ReconciliationBatch || mongoose.model('ReconciliationBatch', reconciliationBatchSchema);
export default ReconciliationBatch;
