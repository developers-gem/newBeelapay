import { User } from '../../models/user.model.js';
import { IdentityDocument } from '../../models/identityDocument.model.js';
import { KycCase } from '../../models/kycCase.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { env } from '../../config/env.js';
import { KYC_STATUS, KYC_TRANSITIONS } from '../../constants/status.js';
import * as privateStorage from '../../services/privateStorage.js';
import { getIdentityVerificationProvider } from '../../services/identityVerification/index.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

function assertTransition(from, to) {
  const allowed = KYC_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw ApiError.conflict(`Cannot move KYC case from "${from}" to "${to}".`);
  }
}

async function getOrCreateCase(userId) {
  let kycCase = await KycCase.findOne({ userId });
  if (!kycCase) {
    kycCase = await KycCase.create({ userId, status: KYC_STATUS.NOT_SUBMITTED, documentIds: [], history: [] });
  }
  return kycCase;
}

async function pushHistory(kycCase, status, changedBy, note) {
  const history = Array.isArray(kycCase.history) ? [...kycCase.history] : [];
  history.push({ status, changedAt: new Date(), changedBy: changedBy || null, note: note || null });
  kycCase.history = history;
}

async function syncUserKycStatus(userId, status) {
  const user = await User.findById(userId);
  if (!user) return;
  user.kycStatus = status;
  await user.save();
}

// ---------------------------------------------------------------------------
// Document upload (brief: "upload identity documents securely")
// ---------------------------------------------------------------------------

export async function uploadDocument({ userId, docType, file }, ctx = {}) {
  if (!file) throw ApiError.badRequest('No file was uploaded.');
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw ApiError.badRequest('Only JPEG, PNG or PDF files are accepted for KYC documents.');
  }
  if (file.size > env.DOCUMENT_MAX_SIZE_BYTES) {
    throw ApiError.badRequest('File exceeds the maximum allowed size.');
  }

  const storageKey = await privateStorage.saveDocument({
    buffer: file.buffer,
    originalFilename: file.originalname,
  });

  const document = await IdentityDocument.create({
    userId,
    docType,
    storageKey,
    originalFilename: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  });

  await recordAudit({
    actor: { sub: userId },
    action: 'kyc.document.uploaded',
    entityType: 'IdentityDocument',
    entityId: document.id,
    correlationId: ctx.correlationId,
    after: { docType, originalFilename: file.originalname },
  });

  return { id: document.id, docType: document.docType, originalFilename: document.originalFilename, uploadedAt: document.uploadedAt };
}

export async function listDocuments(userId) {
  const documents = await IdentityDocument.find({ userId });
  return documents.map((d) => ({
    id: d.id,
    docType: d.docType,
    originalFilename: d.originalFilename,
    sizeBytes: d.sizeBytes,
    uploadedAt: d.uploadedAt,
  }));
}

export async function createDocumentAccessToken({ requesterId, requesterRoles, documentId }, ctx = {}) {
  const document = await IdentityDocument.findById(documentId);
  if (!document) throw ApiError.notFound('Document not found');

  const isOwner = String(document.userId) === String(requesterId);
  const isReviewer = (requesterRoles || []).some((r) => ['compliance', 'admin', 'super_admin'].includes(r));
  if (!isOwner && !isReviewer) {
    throw ApiError.forbidden('You do not have permission to access this document.');
  }

  const token = privateStorage.createSignedAccessToken(document.storageKey, 300);

  await recordAudit({
    actor: { sub: requesterId, roles: requesterRoles },
    action: 'kyc.document.access_token_issued',
    entityType: 'IdentityDocument',
    entityId: documentId,
    correlationId: ctx.correlationId,
  });

  return {
    storageKey: document.storageKey,
    token,
    mimeType: document.mimeType,
    expiresIn: 300,
  };
}

export async function readDocumentBySignedToken(storageKey, token) {
  const verification = privateStorage.verifySignedAccessToken(storageKey, token);
  if (!verification.valid) {
    throw ApiError.unauthorized(`Document access token ${verification.reason}.`);
  }
  const document = await IdentityDocument.findOne({ storageKey });
  if (!document) throw ApiError.notFound('Document not found');

  const buffer = await privateStorage.readDocument(storageKey);
  return { buffer, mimeType: document.mimeType, filename: document.originalFilename };
}

// ---------------------------------------------------------------------------
// Submission + sandbox verification (brief: KYC submission/status workflow)
// ---------------------------------------------------------------------------

export async function submitKyc({ userId, documentIds }, ctx = {}) {
  const documents = await IdentityDocument.find({ userId });
  const ownedDocs = documents.filter((d) => documentIds.includes(d.id));
  if (ownedDocs.length !== documentIds.length) {
    throw ApiError.badRequest('One or more document ids are invalid or not owned by this user.');
  }

  const kycCase = await getOrCreateCase(userId);
  assertTransition(kycCase.status, KYC_STATUS.SUBMITTED);

  kycCase.documentIds = documentIds;
  kycCase.status = KYC_STATUS.SUBMITTED;
  kycCase.submittedAt = new Date();
  await pushHistory(kycCase, KYC_STATUS.SUBMITTED, userId, 'Submitted by customer');
  await kycCase.save();
  await syncUserKycStatus(userId, KYC_STATUS.SUBMITTED);

  // Immediately route to the sandbox provider — never auto-approves; it only
  // moves the case to "under_review" (human decision pending) or rejects
  // outright when required documents are objectively missing.
  assertTransition(KYC_STATUS.SUBMITTED, KYC_STATUS.UNDER_REVIEW);
  kycCase.status = KYC_STATUS.UNDER_REVIEW;
  await pushHistory(kycCase, KYC_STATUS.UNDER_REVIEW, null, 'Routed to sandbox identity verification provider');
  await kycCase.save();
  await syncUserKycStatus(userId, KYC_STATUS.UNDER_REVIEW);

  const provider = getIdentityVerificationProvider();
  const result = await provider.verify({ caseId: kycCase.id, documents: ownedDocs });
  kycCase.providerRef = result.providerRef;
  kycCase.providerResult = result;

  if (result.outcome === 'rejected') {
    assertTransition(KYC_STATUS.UNDER_REVIEW, KYC_STATUS.REJECTED);
    kycCase.status = KYC_STATUS.REJECTED;
    kycCase.reviewerNotes = result.reasons.join(' ');
    await pushHistory(kycCase, KYC_STATUS.REJECTED, null, `Sandbox provider: ${result.reasons.join(' ')}`);
    await syncUserKycStatus(userId, KYC_STATUS.REJECTED);
  }
  // 'manual_review' outcome: case stays at under_review for a human
  // compliance officer (see modules/admin) — it is never auto-approved.

  await kycCase.save();

  await recordAudit({
    actor: { sub: userId },
    action: 'kyc.submitted',
    entityType: 'KycCase',
    entityId: kycCase.id,
    correlationId: ctx.correlationId,
    after: { status: kycCase.status, providerOutcome: result.outcome },
  });

  return getStatus(userId);
}

export async function getStatus(userId) {
  const kycCase = await getOrCreateCase(userId);
  return {
    status: kycCase.status,
    submittedAt: kycCase.submittedAt,
    decidedAt: kycCase.decidedAt,
    reviewerNotes: kycCase.reviewerNotes,
    history: kycCase.history,
  };
}

// ---------------------------------------------------------------------------
// Compliance-officer decision (consumed by modules/admin)
// ---------------------------------------------------------------------------

export async function decideKycCase({ userId, decidedBy, status, note }, ctx = {}) {
  const kycCase = await KycCase.findOne({ userId });
  if (!kycCase) throw ApiError.notFound('No KYC case exists for this user.');

  assertTransition(kycCase.status, status);

  kycCase.status = status;
  kycCase.decidedAt = new Date();
  kycCase.decidedBy = decidedBy;
  kycCase.reviewerNotes = note || kycCase.reviewerNotes;
  await pushHistory(kycCase, status, decidedBy, note);
  await kycCase.save();
  await syncUserKycStatus(userId, status);

  await recordAudit({
    actor: { sub: decidedBy },
    action: 'kyc.decision',
    entityType: 'KycCase',
    entityId: kycCase.id,
    correlationId: ctx.correlationId,
    after: { status, note },
  });

  return getStatus(userId);
}

export async function listCasesForReview(statusFilter) {
  const filter = statusFilter ? { status: statusFilter } : {};
  const cases = await KycCase.find(filter);
  const people = await User.find({ _id: { $in: cases.map((c) => c.userId) } });
  const names = new Map(people.map((p) => [String(p.id), p.legalName]));
  return cases.map((c) => ({
    userId: c.userId,
    customerName: names.get(String(c.userId)) ?? null,
    status: c.status,
    submittedAt: c.submittedAt,
    providerRef: c.providerRef,
  }));
}

export default {
  uploadDocument,
  listDocuments,
  createDocumentAccessToken,
  readDocumentBySignedToken,
  submitKyc,
  getStatus,
  decideKycCase,
  listCasesForReview,
};
