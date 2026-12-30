import mongoose from 'mongoose';
import { ENQUIRY_STATUSES, ENQUIRY_TOPICS } from '@beelapay/api-contracts/schemas';

/** A message sent through the public website's contact form. */
const enquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, default: null },
    phone: { type: String, default: null },
    topic: { type: String, enum: ENQUIRY_TOPICS, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ENQUIRY_STATUSES, default: 'new' },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    handledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

enquirySchema.index({ status: 1, createdAt: -1 });

export const Enquiry = mongoose.models.Enquiry || mongoose.model('Enquiry', enquirySchema);
export default Enquiry;
