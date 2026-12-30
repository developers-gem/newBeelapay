import './helpers/testEnv.js';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createFakeCollection } from './helpers/fakeCollection.js';

const userStore = createFakeCollection();
const refreshTokenStore = createFakeCollection();
const deviceStore = createFakeCollection();
const otpStore = createFakeCollection();
const auditStore = createFakeCollection();
const smsConfigStore = createFakeCollection();
const smsMessageStore = createFakeCollection();
const identityDocumentStore = createFakeCollection();
const kycCaseStore = createFakeCollection();

vi.mock('../src/models/user.model.js', () => ({
  User: {
    findOne: (filter) => userStore.findOne(filter),
    findById: (id) => userStore.findById(id),
    find: (filter) => userStore.find(filter),
    create: (data) => userStore.create(data),
  },
}));
vi.mock('../src/models/refreshToken.model.js', () => ({
  RefreshToken: {
    findOne: (filter) => refreshTokenStore.findOne(filter),
    findById: (id) => refreshTokenStore.findById(id),
    create: (data) => refreshTokenStore.create(data),
    updateMany: (filter, update) => refreshTokenStore.updateMany(filter, update),
  },
}));
vi.mock('../src/models/device.model.js', () => ({
  Device: {
    findOne: (filter) => deviceStore.findOne(filter),
    findById: (id) => deviceStore.findById(id),
    find: (filter) => deviceStore.find(filter),
    create: (data) => deviceStore.create(data),
  },
}));
vi.mock('../src/models/otp.model.js', () => ({
  Otp: {
    findOne: (filter) => otpStore.findOne(filter),
    create: (data) => otpStore.create(data),
  },
}));
vi.mock('../src/models/auditEvent.model.js', () => ({
  AuditEvent: { create: (data) => auditStore.create(data) },
}));
vi.mock('../src/models/smsConfig.model.js', () => ({
  SmsConfig: {
    findOne: (filter) => smsConfigStore.findOne(filter),
    create: (data) => smsConfigStore.create(data),
  },
}));
vi.mock('../src/models/smsMessage.model.js', () => ({
  SmsMessage: {
    findOne: (filter) => smsMessageStore.findOne(filter),
    find: (filter) => smsMessageStore.find(filter),
    create: (data) => smsMessageStore.create(data),
  },
}));
vi.mock('../src/models/identityDocument.model.js', () => ({
  IdentityDocument: {
    find: (filter) => identityDocumentStore.find(filter),
    findOne: (filter) => identityDocumentStore.findOne(filter),
    findById: (id) => identityDocumentStore.findById(id),
    create: (data) => identityDocumentStore.create(data),
  },
}));
vi.mock('../src/models/kycCase.model.js', () => ({
  KycCase: {
    findOne: (filter) => kycCaseStore.findOne(filter),
    find: (filter) => kycCaseStore.find(filter),
    create: (data) => kycCaseStore.create(data),
  },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const app = createApp();

beforeEach(async () => {
  await userStore.deleteMany();
  await refreshTokenStore.deleteMany();
  await deviceStore.deleteMany();
  await otpStore.deleteMany();
  await auditStore.deleteMany();
  await smsConfigStore.deleteMany();
  await smsMessageStore.deleteMany();
  await identityDocumentStore.deleteMany();
  await kycCaseStore.deleteMany();
});

const payload = {
  phone: '+211900000010',
  legalName: 'KYC Customer',
  residenceCountry: 'SS',
  password: 'a-very-strong-password',
};

async function registerAndVerify(phone = payload.phone) {
  const registerRes = await request(app).post('/api/v1/auth/register').send({ ...payload, phone });
  const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
    phone,
    code: registerRes.body.devCode,
    purpose: 'registration',
  });
  return verifyRes.body;
}

/** Mints an access token for a synthetic compliance-officer actor, bypassing
 * registration (the brief's role list includes staff roles that are
 * provisioned out-of-band, not self-registered — this mirrors that). */
function tokenForRole(sub, roles) {
  // requireAuth checks the live account, so staff need a record, not just a token.
  if (!userStore._store.has(sub)) userStore._store.set(sub, { id: sub, _id: sub, phone: '+0000000000', roles, status: 'active' });
  return jwt.sign({ sub, phone: '+0000000000', roles, status: 'active' }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

function uploadDoc(accessToken, docType, content = 'fake-bytes') {
  return request(app)
    .post('/api/v1/kyc/documents')
    .set('Authorization', `Bearer ${accessToken}`)
    .field('docType', docType)
    .attach('file', Buffer.from(content), { filename: `${docType}.jpg`, contentType: 'image/jpeg' });
}

describe('KYC document upload (brief: "upload identity documents securely")', () => {
  it('uploads a document and lists it back', async () => {
    const { accessToken } = await registerAndVerify();

    const upload = await uploadDoc(accessToken, 'national_id');
    expect(upload.status).toBe(201);
    expect(upload.body.id).toBeTruthy();

    const list = await request(app)
      .get('/api/v1/kyc/documents')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.documents).toHaveLength(1);
  });

  it('rejects an unsupported file type', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .post('/api/v1/kyc/documents')
      .set('Authorization', `Bearer ${accessToken}`)
      .field('docType', 'national_id')
      .attach('file', Buffer.from('not an image'), { filename: 'doc.exe', contentType: 'application/x-msdownload' });
    expect(res.status).toBe(400);
  });

  it('rejects upload without authentication', async () => {
    const res = await request(app)
      .post('/api/v1/kyc/documents')
      .field('docType', 'national_id')
      .attach('file', Buffer.from('x'), { filename: 'a.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(401);
  });
});

describe('KYC submission + sandbox verification workflow', () => {
  it('routes a complete submission (id + selfie) to under_review, never auto-approved', async () => {
    const { accessToken } = await registerAndVerify();
    const auth = `Bearer ${accessToken}`;

    const idDoc = await uploadDoc(accessToken, 'national_id');
    const selfie = await uploadDoc(accessToken, 'selfie');

    const submit = await request(app)
      .post('/api/v1/kyc/submit')
      .set('Authorization', auth)
      .send({ documentIds: [idDoc.body.id, selfie.body.id] });

    expect(submit.status).toBe(200);
    expect(submit.body.status).toBe('under_review');

    const status = await request(app).get('/api/v1/kyc/status').set('Authorization', auth);
    expect(status.status).toBe(200);
    expect(status.body.status).toBe('under_review');
  });

  it('rejects an incomplete submission (missing selfie) automatically, citing the reason', async () => {
    const { accessToken } = await registerAndVerify();
    const idDoc = await uploadDoc(accessToken, 'national_id');

    const submit = await request(app)
      .post('/api/v1/kyc/submit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ documentIds: [idDoc.body.id] });

    expect(submit.status).toBe(200);
    expect(submit.body.status).toBe('rejected');
    expect(submit.body.reviewerNotes).toMatch(/selfie/i);
  });

  it('rejects a submission that references a document id owned by another user', async () => {
    const userA = await registerAndVerify('+211900000011');
    const userB = await registerAndVerify('+211900000012');
    const docB = await uploadDoc(userB.accessToken, 'national_id');

    const submit = await request(app)
      .post('/api/v1/kyc/submit')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ documentIds: [docB.body.id] });
    expect(submit.status).toBe(400);
  });

  it('shows not_submitted status before any submission', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app).get('/api/v1/kyc/status').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('not_submitted');
  });
});

describe('Signed document access (private storage)', () => {
  it('issues a short-lived access token and streams the document through it', async () => {
    const { accessToken } = await registerAndVerify();
    const upload = await uploadDoc(accessToken, 'national_id', 'the-actual-bytes');

    const tokenRes = await request(app)
      .get(`/api/v1/kyc/documents/${upload.body.id}/access-token`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.token).toBeTruthy();

    const download = await request(app)
      .get('/api/v1/documents/raw')
      .query({ key: tokenRes.body.storageKey, token: tokenRes.body.token });
    expect(download.status).toBe(200);
    expect(Buffer.from(download.body).toString()).toBe('the-actual-bytes');
  });

  it('rejects a document access-token request from a user who does not own the document', async () => {
    const owner = await registerAndVerify('+211900000013');
    const stranger = await registerAndVerify('+211900000014');
    const upload = await uploadDoc(owner.accessToken, 'national_id');

    const res = await request(app)
      .get(`/api/v1/kyc/documents/${upload.body.id}/access-token`)
      .set('Authorization', `Bearer ${stranger.accessToken}`);
    expect(res.status).toBe(403);
  });

  it('rejects the raw download endpoint with a missing or invalid token', async () => {
    const { accessToken } = await registerAndVerify();
    const upload = await uploadDoc(accessToken, 'national_id');

    const noToken = await request(app).get('/api/v1/documents/raw').query({ key: 'whatever' });
    expect(noToken.status).toBe(400);

    const badToken = await request(app)
      .get('/api/v1/documents/raw')
      .query({ key: upload.body.id, token: 'garbage.token' });
    expect(badToken.status).toBe(401);
  });
});

describe('Compliance-officer review (RBAC — brief: 10-role matrix + "test all ... unauthorized access")', () => {
  it('lets a compliance officer approve a case under review; a customer cannot', async () => {
    const { accessToken, profile } = await registerAndVerify();
    const idDoc = await uploadDoc(accessToken, 'national_id');
    const selfie = await uploadDoc(accessToken, 'selfie');
    await request(app)
      .post('/api/v1/kyc/submit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ documentIds: [idDoc.body.id, selfie.body.id] });

    const customerAttempt = await request(app)
      .post(`/api/v1/admin/kyc/cases/${profile.id}/decision`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'approved', note: 'self-approving, should fail' });
    expect(customerAttempt.status).toBe(403);

    const complianceToken = tokenForRole('compliance-officer-1', ['compliance']);
    const decision = await request(app)
      .post(`/api/v1/admin/kyc/cases/${profile.id}/decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ status: 'approved', note: 'Documents verified manually.' });

    expect(decision.status).toBe(200);
    expect(decision.body.status).toBe('approved');
  });

  it('rejects an invalid state transition (e.g. approving a case that was never submitted)', async () => {
    const { profile, accessToken } = await registerAndVerify();
    // Touching GET /kyc/status as the customer lazily creates a
    // not_submitted case (mirrors real usage: the status screen is usually
    // opened before anything is uploaded).
    await request(app).get('/api/v1/kyc/status').set('Authorization', `Bearer ${accessToken}`);

    const complianceToken = tokenForRole('compliance-officer-2', ['compliance']);
    const res = await request(app)
      .post(`/api/v1/admin/kyc/cases/${profile.id}/decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ status: 'approved' });
    expect(res.status).toBe(409);
  });

  it('rejects the admin KYC queue for an unauthenticated or unauthorized caller', async () => {
    const noAuth = await request(app).get('/api/v1/admin/kyc/cases');
    expect(noAuth.status).toBe(401);

    const { accessToken } = await registerAndVerify();
    const wrongRole = await request(app)
      .get('/api/v1/admin/kyc/cases')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(wrongRole.status).toBe(403);

    const complianceToken = tokenForRole('compliance-officer-3', ['compliance']);
    const allowed = await request(app)
      .get('/api/v1/admin/kyc/cases')
      .set('Authorization', `Bearer ${complianceToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.cases.every((c) => 'customerName' in c)).toBe(true);
  });
});

describe('Account-status management (brief item 12 — RBAC)', () => {
  it('lets support/admin change a customer account status; a customer cannot', async () => {
    const { accessToken, profile } = await registerAndVerify();

    const selfAttempt = await request(app)
      .post(`/api/v1/admin/users/${profile.id}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'restricted', reason: 'self-service, should fail' });
    expect(selfAttempt.status).toBe(403);

    const supportToken = tokenForRole('support-agent-1', ['support']);
    const res = await request(app)
      .post(`/api/v1/admin/users/${profile.id}/status`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ status: 'restricted', reason: 'Suspicious activity reported.' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('restricted');
  });
});
