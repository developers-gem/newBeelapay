import { Enquiry } from '../../models/enquiry.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';

function toView(enquiry) {
  const { id, name, email, phone, topic, message, status, createdAt, handledAt } = enquiry;
  return { id, name, email, phone, topic, message, status, createdAt, handledAt };
}

export async function submitEnquiry({ companyWebsite, ...enquiry }) {
  // A filled honeypot gets the same answer as a real message, so a bot learns nothing.
  if (companyWebsite) return;
  await Enquiry.create({
    name: enquiry.name,
    email: enquiry.email ?? null,
    phone: enquiry.phone ?? null,
    topic: enquiry.topic,
    message: enquiry.message,
    status: 'new',
  });
}

export async function listEnquiries({ status, limit }) {
  const enquiries = await Enquiry.find(status ? { status } : {})
    .sort({ createdAt: -1 })
    .limit(limit);
  return enquiries.map(toView);
}

export async function setEnquiryStatus(id, status, ctx) {
  const enquiry = await Enquiry.findById(id);
  if (!enquiry) throw ApiError.notFound('Enquiry not found');

  const before = enquiry.status;
  enquiry.status = status;
  enquiry.handledBy = status === 'handled' ? ctx.actor.sub : null;
  enquiry.handledAt = status === 'handled' ? new Date() : null;
  await enquiry.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'enquiry.status_changed',
    entityType: 'Enquiry',
    entityId: enquiry.id,
    correlationId: ctx.correlationId,
    ipAddress: ctx.ipAddress,
    before: { status: before },
    after: { status },
  });
  return toView(enquiry);
}
