import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { kycSubmitRequestSchema } from '@beelapay/api-contracts/schemas';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';
import * as kycService from './kyc.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.DOCUMENT_MAX_SIZE_BYTES },
});

const docTypeSchema = z.enum([
  'national_id',
  'passport',
  'drivers_license',
  'proof_of_address',
  'selfie',
  // M08 merchant KYB document types — see identityDocument.model.js's comment.
  'business_registration_certificate',
  'tax_registration_certificate',
  'proof_of_business_address',
  'owner_identity_document',
]);

// Mounted at /api/v1/kyc in app.js — all routes require an authenticated customer.
export const kycRouter = Router();
kycRouter.use(requireAuth);

kycRouter.post('/documents', upload.single('file'), async (req, res, next) => {
  try {
    const docType = docTypeSchema.parse(req.body.docType);
    const document = await kycService.uploadDocument(
      { userId: req.user.sub, docType, file: req.file },
      { correlationId: req.correlationId },
    );
    res.status(201).json(document);
  } catch (err) {
    next(err instanceof Error && err.name === 'ZodError' ? ApiError.badRequest('Invalid or missing docType.') : err);
  }
});

kycRouter.get('/documents', async (req, res, next) => {
  try {
    const documents = await kycService.listDocuments(req.user.sub);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
});

kycRouter.get('/documents/:id/access-token', async (req, res, next) => {
  try {
    const result = await kycService.createDocumentAccessToken(
      { requesterId: req.user.sub, requesterRoles: req.user.roles, documentId: req.params.id },
      { correlationId: req.correlationId },
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

kycRouter.post('/submit', validate(kycSubmitRequestSchema), async (req, res, next) => {
  try {
    const status = await kycService.submitKyc(
      { userId: req.user.sub, documentIds: req.body.documentIds },
      { correlationId: req.correlationId },
    );
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});

kycRouter.get('/status', async (req, res, next) => {
  try {
    const status = await kycService.getStatus(req.user.sub);
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});

// Signed-URL-protected document download — intentionally NOT behind
// requireAuth. Access control is the HMAC-signed, time-limited token issued
// by GET /kyc/documents/:id/access-token, matching the contract a real
// S3/GCS presigned URL would present (see services/privateStorage.js).
export const documentsRouter = Router();
documentsRouter.get('/raw', async (req, res, next) => {
  try {
    const { key, token } = req.query;
    if (!key || !token) throw ApiError.badRequest('Missing key or token.');
    const { buffer, mimeType, filename } = await kycService.readDocumentBySignedToken(String(key), String(token));
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default kycRouter;
