import mongoose from 'mongoose';

/** Held by the one server doing a background job. Expires by itself if that server stops. */
const jobLockSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  lockedUntil: { type: Date, required: true },
  holder: { type: String, default: null },
});

export const JobLock = mongoose.models.JobLock || mongoose.model('JobLock', jobLockSchema);
export default JobLock;
