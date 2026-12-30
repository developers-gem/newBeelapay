import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

/**
 * Private document storage for KYC uploads. Per brief security
 * requirements ("private document storage") and
 * 05_Security_Compliance_Roles_Permissions.md Part A.5 ("no public,
 * unauthenticated access to KYC documents at any time... signed,
 * short-lived URLs only").
 *
 * This foundations-phase implementation writes to a private local
 * directory (never served by a static file handler) and issues HMAC-signed,
 * expiring access tokens instead of real cloud "signed URLs" — no AWS/GCS
 * credentials are invented here. The access-token verification shape
 * (storageKey + expiry + HMAC signature) is the same contract a real
 * S3/GCS presigned-URL integration would need to satisfy, so swapping the
 * implementation later does not change any calling code's expectations.
 */
const STORAGE_ROOT = env.DOCUMENT_STORAGE_ROOT;
const SIGNING_SECRET = env.DOCUMENT_SIGNING_SECRET;
const DEFAULT_TTL_SECONDS = 300; // 5 minutes

async function ensureRoot() {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
}

export async function saveDocument({ buffer, originalFilename }) {
  await ensureRoot();
  const storageKey = `${crypto.randomUUID()}-${sanitizeFilename(originalFilename)}`;
  const filePath = path.join(STORAGE_ROOT, storageKey);
  await fs.writeFile(filePath, buffer, { mode: 0o600 });
  return storageKey;
}

export async function readDocument(storageKey) {
  const filePath = resolveSafePath(storageKey);
  return fs.readFile(filePath);
}

export async function deleteDocument(storageKey) {
  const filePath = resolveSafePath(storageKey);
  await fs.rm(filePath, { force: true });
}

export function createSignedAccessToken(storageKey, ttlSeconds = DEFAULT_TTL_SECONDS) {
  const expiresAt = Date.now() + ttlSeconds * 1000;
  const signature = sign(storageKey, expiresAt);
  return `${expiresAt}.${signature}`;
}

export function verifySignedAccessToken(storageKey, token) {
  const [expiresAtRaw, signature] = String(token).split('.');
  const expiresAt = Number(expiresAtRaw);

  if (!expiresAt || !signature) return { valid: false, reason: 'malformed_token' };
  if (Date.now() > expiresAt) return { valid: false, reason: 'expired' };

  const expectedSignature = sign(storageKey, expiresAt);
  const valid =
    signature.length === expectedSignature.length &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));

  return valid ? { valid: true } : { valid: false, reason: 'invalid_signature' };
}

function sign(storageKey, expiresAt) {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${storageKey}.${expiresAt}`)
    .digest('hex');
}

function sanitizeFilename(name) {
  return String(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

/** Prevents path traversal — storageKey must resolve to a file directly inside STORAGE_ROOT. */
function resolveSafePath(storageKey) {
  const resolved = path.resolve(STORAGE_ROOT, storageKey);
  if (!resolved.startsWith(path.resolve(STORAGE_ROOT) + path.sep)) {
    throw new Error('Invalid storage key');
  }
  return resolved;
}

export default {
  saveDocument,
  readDocument,
  deleteDocument,
  createSignedAccessToken,
  verifySignedAccessToken,
};
