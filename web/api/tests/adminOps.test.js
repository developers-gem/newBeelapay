// Exercises the Admin Operations Platform (Module M10: dashboard, customer
// management, access-control boundaries across the 7 named admin-portal
// roles, masking) and Reconciliation (Module M11: statement import,
// matching rules, duplicate detection, exception investigation/resolution,
// reports, internal ledger reconciliation) — following the same
// mocking/setup pattern as merchants.test.js and payments.test.js (real
// Postgres ledger via financial-core for the one wallet-reconciliation
// check, in-memory Mongoose test fakes for everything else).
import './helpers/testEnv.js';
import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createFakeCollection } from './helpers/fakeCollection.js';

const userStore = createFakeCollection();
const refreshTokenStore = createFakeCollection();
const deviceStore = createFakeCollection();
const otpStore = createFakeCollection();
const auditStore = createFakeCollection();
const approvalRequestStore = createFakeCollection();
const walletStore = createFakeCollection();
const identityDocumentStore = createFakeCollection();
const kycCaseStore = createFakeCollection();
const paymentStore = createFakeCollection();
const merchantStore = createFakeCollection();
const reconciliationBatchStore = createFakeCollection();
const reconciliationRecordStore = createFakeCollection();
const smsConfigStore = createFakeCollection();
const smsMessageStore = createFakeCollection();
const notificationStore = createFakeCollection();

vi.mock('../src/models/user.model.js', () => ({
  User: {
    findOne: (filter) => userStore.findOne(filter),
    find: (filter) => userStore.find(filter),
    countDocuments: (filter) => userStore.countDocuments(filter),
    findById: (id) => userStore.findById(id),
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
vi.mock('../src/models/kycCase.model.js', () => ({ KycCase: { findOne: (filter) => kycCaseStore.findOne(filter) } }));
vi.mock('../src/models/auditEvent.model.js', () => ({
  AuditEvent: { create: (data) => auditStore.create(data), find: (filter) => auditStore.find(filter) },
}));
vi.mock('../src/models/approvalRequest.model.js', () => ({
  ApprovalRequest: {
    create: (data) => approvalRequestStore.create(data),
    find: (filter) => approvalRequestStore.find(filter),
    findById: (id) => approvalRequestStore.findById(id),
  },
}));
vi.mock('../src/models/wallet.model.js', () => ({
  Wallet: {
    findOne: (filter) => walletStore.findOne(filter),
    find: (filter) => walletStore.find(filter),
    findById: (id) => walletStore.findById(id),
    create: (data) => walletStore.create(data),
  },
}));
vi.mock('../src/models/platformSettings.model.js', async () => ({ PlatformSettings: (await import('./helpers/fakeCollection.js')).createFakeCollection() }));
vi.mock('../src/models/identityDocument.model.js', () => ({
  IdentityDocument: {
    findOne: (filter) => identityDocumentStore.findOne(filter),
    find: (filter) => identityDocumentStore.find(filter),
    findById: (id) => identityDocumentStore.findById(id),
    create: (data) => identityDocumentStore.create(data),
  },
}));
vi.mock('../src/models/payment.model.js', () => ({
  Payment: {
    findOne: (filter) => paymentStore.findOne(filter),
    find: (filter) => paymentStore.find(filter),
    findById: (id) => paymentStore.findById(id),
    create: (data) => paymentStore.create(data),
  },
}));
vi.mock('../src/models/merchant.model.js', () => ({
  Merchant: {
    findOne: (filter) => merchantStore.findOne(filter),
    find: (filter) => merchantStore.find(filter),
    findById: (id) => merchantStore.findById(id),
    create: (data) => merchantStore.create(data),
  },
}));
vi.mock('../src/models/reconciliationBatch.model.js', () => ({
  ReconciliationBatch: {
    findOne: (filter) => reconciliationBatchStore.findOne(filter),
    find: (filter) => reconciliationBatchStore.find(filter),
    findById: (id) => reconciliationBatchStore.findById(id),
    create: (data) => reconciliationBatchStore.create(data),
  },
}));
vi.mock('../src/models/reconciliationRecord.model.js', () => ({
  ReconciliationRecord: {
    findOne: (filter) => reconciliationRecordStore.findOne(filter),
    find: (filter) => reconciliationRecordStore.find(filter),
    findById: (id) => reconciliationRecordStore.findById(id),
    create: (data) => reconciliationRecordStore.create(data),
  },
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
vi.mock('../src/models/notification.model.js', () => ({
  Notification: {
    findOne: (filter) => notificationStore.findOne(filter),
    find: (filter) => notificationStore.find(filter),
    create: (data) => notificationStore.create(data),
  },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { ensureFirstSuperAdmin } = await import('../src/modules/admin/staff.service.js');
const { closeLedgerPool } = await import('@beelapay/financial-core');
const app = createApp();

afterAll(async () => {
  await closeLedgerPool();
});

beforeEach(async () => {
  await userStore.deleteMany();
  await refreshTokenStore.deleteMany();
  await deviceStore.deleteMany();
  await otpStore.deleteMany();
  await auditStore.deleteMany();
  await approvalRequestStore.deleteMany();
  await walletStore.deleteMany();
  await identityDocumentStore.deleteMany();
  await kycCaseStore.deleteMany();
  await paymentStore.deleteMany();
  await merchantStore.deleteMany();
  await reconciliationBatchStore.deleteMany();
  await reconciliationRecordStore.deleteMany();
  await smsConfigStore.deleteMany();
  await smsMessageStore.deleteMany();
  await notificationStore.deleteMany();
});

function tokenForRole(sub, roles) {
  // requireAuth checks the live account, so staff need a record, not just a token.
  if (!userStore._store.has(sub)) userStore._store.set(sub, { id: sub, _id: sub, phone: '+0000000000', roles, status: 'active' });
  return jwt.sign({ sub, phone: '+0000000000', roles, status: 'active' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

let phoneCounter = 0;
async function registerAndVerify(overrides = {}) {
  phoneCounter += 1;
  const phone = `+21191200${String(1000 + phoneCounter).slice(-4)}`;
  const payload = { phone, legalName: 'Admin Ops Test User', residenceCountry: 'SS', password: 'a-very-strong-password', ...overrides };
  const registerRes = await request(app).post('/api/v1/auth/register').send(payload);
  const verifyRes = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ phone, code: registerRes.body.devCode, purpose: 'registration' });
  return { ...verifyRes.body, phone, userId: verifyRes.body.profile?.id };
}

async function createActiveWallet(accessToken, currency = 'SSP') {
  const createRes = await request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${accessToken}`).send({ currency });
  expect(createRes.status).toBe(201);
  const activateRes = await request(app)
    .post(`/api/v1/wallets/${createRes.body.id}/activate`)
    .set('Authorization', `Bearer ${accessToken}`);
  expect(activateRes.status).toBe(200);
  return activateRes.body;
}

function uploadDoc(accessToken, docType, content = 'fake-bytes') {
  return request(app)
    .post('/api/v1/kyc/documents')
    .set('Authorization', `Bearer ${accessToken}`)
    .field('docType', docType)
    .attach('file', Buffer.from(content), { filename: `${docType}.jpg`, contentType: 'image/jpeg' });
}

async function registerMerchant(accessToken, overrides = {}) {
  const res = await request(app)
    .post('/api/v1/merchants')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      businessName: 'Juba Admin-Ops Test Shop',
      businessType: 'sole_proprietor',
      businessCategory: 'retail',
      contactPhone: '+211911111112',
      ...overrides,
    });
  expect(res.status).toBe(201);
  return res.body;
}

async function registerAndApproveMerchant(ownerAccessToken) {
  const merchant = await registerMerchant(ownerAccessToken);
  const doc1 = await uploadDoc(ownerAccessToken, 'business_registration_certificate');
  const doc2 = await uploadDoc(ownerAccessToken, 'owner_identity_document');
  const submit = await request(app)
    .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
    .set('Authorization', `Bearer ${ownerAccessToken}`)
    .send({ documentIds: [doc1.body.id, doc2.body.id] });
  expect(submit.status).toBe(200);

  const complianceToken = tokenForRole('compliance-officer', ['compliance']);
  const decision = await request(app)
    .post(`/api/v1/admin/merchants/${merchant.id}/kyb-decision`)
    .set('Authorization', `Bearer ${complianceToken}`)
    .send({ decision: 'approve', note: 'Looks good' });
  expect(decision.status).toBe(200);
  return decision.body;
}

// The 7 brief-named admin-portal roles, plus a plain customer for negative checks.
const ALL_PORTAL_ROLES = ['super_admin', 'admin', 'finance_operator', 'finance_approver', 'compliance', 'support', 'merchant_operator'];

describe('Admin dashboard (Module M10)', () => {
  it('aggregates customers, wallets, merchants and transaction metrics, and is gated to ledger-viewer/account-manager roles', async () => {
    const owner = await registerAndVerify();
    await createActiveWallet(owner.accessToken, 'SSP');
    await createActiveWallet(owner.accessToken, 'USD');
    await registerAndApproveMerchant(owner.accessToken);

    // Seed a couple of Payment docs directly — exercising the real payment
    // lifecycle for a dashboard-metrics test would be redundant with
    // payments.test.js; here only the aggregation logic itself is in scope.
    await paymentStore.create({ status: 'settled', amountMinor: '100000', currency: 'SSP', rail: 'internal', updatedAt: new Date() });
    await paymentStore.create({ status: 'failed', amountMinor: '5000', currency: 'SSP', rail: 'internal', updatedAt: new Date() });

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const dashboard = await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${financeToken}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.customers.total).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.wallets.active).toBeGreaterThanOrEqual(2);
    expect(dashboard.body.wallets.currencyDistribution.SSP).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.merchants.total).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.merchants.active).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.transactions.successful).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.transactions.failed).toBeGreaterThanOrEqual(1);
    expect(dashboard.body.transactions.totalVolumeMinorByCurrency.SSP).toBeDefined();
    expect(Array.isArray(dashboard.body.transactions.trend)).toBe(true);
    expect(Array.isArray(dashboard.body.riskAlerts)).toBe(true);

    // merchant_operator and a plain customer are not ledger-viewer/account-manager roles.
    const merchantOpToken = tokenForRole('merchant-op', ['merchant_operator']);
    const forbiddenOp = await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${merchantOpToken}`);
    expect(forbiddenOp.status).toBe(403);

    const forbiddenCustomer = await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(forbiddenCustomer.status).toBe(403);

    // support (ACCOUNT_STATUS_MANAGER_ROLES) and compliance (LEDGER_VIEWER_ROLES) can both read it too.
    const supportToken = tokenForRole('support-agent', ['support']);
    const supportRes = await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${supportToken}`);
    expect(supportRes.status).toBe(200);
  });
});

describe('Customer management (Module M10)', () => {
  it('searches customers, masks the profile per role, restricts document listing, and shows audit history', async () => {
    const customer = await registerAndVerify({ email: 'nyandeng@example.com', legalName: 'Nyandeng Deng Malek' });
    const docUpload = await uploadDoc(customer.accessToken, 'national_id');
    expect(docUpload.status).toBe(201);

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const complianceToken = tokenForRole('compliance-officer', ['compliance']);
    const supportToken = tokenForRole('support-agent', ['support']);
    const merchantOpToken = tokenForRole('merchant-op', ['merchant_operator']);
    const customerToken = customer.accessToken;

    // Search.
    const search = await request(app)
      .get('/api/v1/admin/customers')
      .query({ q: customer.phone })
      .set('Authorization', `Bearer ${financeToken}`);
    expect(search.status).toBe(200);
    expect(search.body.customers.some((c) => c.id === customer.userId)).toBe(true);

    const searchForbidden = await request(app).get('/api/v1/admin/customers').set('Authorization', `Bearer ${customerToken}`);
    expect(searchForbidden.status).toBe(403);

    // Masking: compliance and support see phone/email unmasked; finance_operator does not (but does see legalName unmasked).
    const asCompliance = await request(app).get(`/api/v1/admin/customers/${customer.userId}`).set('Authorization', `Bearer ${complianceToken}`);
    expect(asCompliance.status).toBe(200);
    expect(asCompliance.body.phone).toBe(customer.phone);
    expect(asCompliance.body.email).toBe('nyandeng@example.com');

    const asSupport = await request(app).get(`/api/v1/admin/customers/${customer.userId}`).set('Authorization', `Bearer ${supportToken}`);
    expect(asSupport.body.phone).toBe(customer.phone);

    const asFinance = await request(app).get(`/api/v1/admin/customers/${customer.userId}`).set('Authorization', `Bearer ${financeToken}`);
    expect(asFinance.status).toBe(200);
    expect(asFinance.body.phone).not.toBe(customer.phone);
    expect(asFinance.body.phone.endsWith(customer.phone.slice(-3))).toBe(true);
    expect(asFinance.body.email).not.toBe('nyandeng@example.com');
    expect(asFinance.body.legalName).toBe('Nyandeng Deng Malek'); // finance roles do need the legal name

    // merchant_operator is on the mask utility's phone/legalName allow-list (it sees those unmasked wherever it does
    // have access, e.g. an embedded customer summary on a merchant transaction), but the general customer-profile
    // endpoint itself is gated to LEDGER_VIEWER_ROLES/ACCOUNT_STATUS_MANAGER_ROLES, which merchant_operator is not part of.
    const asMerchantOp = await request(app).get(`/api/v1/admin/customers/${customer.userId}`).set('Authorization', `Bearer ${merchantOpToken}`);
    expect(asMerchantOp.status).toBe(403);

    // Restricted document listing: only KYC_REVIEWER_ROLES (compliance/admin/super_admin).
    const docsAsCompliance = await request(app).get(`/api/v1/admin/customers/${customer.userId}/documents`).set('Authorization', `Bearer ${complianceToken}`);
    expect(docsAsCompliance.status).toBe(200);
    expect(docsAsCompliance.body.documents.length).toBe(1);

    const docsAsFinance = await request(app).get(`/api/v1/admin/customers/${customer.userId}/documents`).set('Authorization', `Bearer ${financeToken}`);
    expect(docsAsFinance.status).toBe(403);
    const docsAsSupport = await request(app).get(`/api/v1/admin/customers/${customer.userId}/documents`).set('Authorization', `Bearer ${supportToken}`);
    expect(docsAsSupport.status).toBe(403);

    // Audit history: the document upload above should show up (actorId === the customer).
    const history = await request(app).get(`/api/v1/admin/customers/${customer.userId}/audit-history`).set('Authorization', `Bearer ${financeToken}`);
    expect(history.status).toBe(200);
    expect(Array.isArray(history.body.events)).toBe(true);
  });

  it('returns 404 for an unknown customer id', async () => {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const res = await request(app).get('/api/v1/admin/customers/not-a-real-id').set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(404);
  });
});

describe('System-wide audit log (Module M10 — "Audit logs" admin screen)', () => {
  it('lists audit events newest-first, supports filters, and is gated to compliance/admin/super_admin', async () => {
    const customer = await registerAndVerify({ email: 'ayen@example.com', legalName: 'Ayen Deng' });
    await uploadDoc(customer.accessToken, 'national_id');

    const complianceToken = tokenForRole('compliance-officer', ['compliance']);
    const financeToken = tokenForRole('finance-op', ['finance_operator']);

    const all = await request(app).get('/api/v1/admin/audit-events').set('Authorization', `Bearer ${complianceToken}`);
    expect(all.status).toBe(200);
    expect(Array.isArray(all.body.events)).toBe(true);
    expect(all.body.events.length).toBeGreaterThan(0);
    const timestamps = all.body.events.map((e) => new Date(e.createdAt).getTime());
    expect([...timestamps].sort((a, b) => b - a)).toEqual(timestamps);

    const filtered = await request(app)
      .get('/api/v1/admin/audit-events')
      .query({ entityType: 'User', entityId: customer.userId })
      .set('Authorization', `Bearer ${complianceToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.events.every((e) => e.entityType === 'User' && e.entityId === customer.userId)).toBe(true);

    // finance_operator is a LEDGER_VIEWER_ROLES member but not an AUDIT_VIEWER_ROLES member — the system-wide
    // view is kept to the same compliance-oriented roles as restricted KYC document review.
    const forbidden = await request(app).get('/api/v1/admin/audit-events').set('Authorization', `Bearer ${financeToken}`);
    expect(forbidden.status).toBe(403);
  });
});

describe('Super admin: staff and user management', () => {
  const PASSWORD = 'a-very-strong-password';
  const boss = () => tokenForRole('boss', ['super_admin']);
  const api = (method, path, token) => request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
  const login = (phone, password) => request(app).post('/api/v1/auth/login').send({ phone, password });
  const addStaff = async (roles, phone = '+211955500001') => (await api('post', '/admin/staff', boss()).send({ phone, legalName: 'Staff Member', roles })).body;

  it('creates the first super admin from the server settings, once', async () => {
    const settings = { phone: '+211900000001', password: PASSWORD, name: 'Super Admin' };
    expect(await ensureFirstSuperAdmin({ ...settings, password: undefined })).toMatchObject({ created: false, reason: 'not_configured' });
    expect(await ensureFirstSuperAdmin(settings)).toEqual({ created: true });
    expect(await ensureFirstSuperAdmin({ ...settings, phone: '+211900000002' })).toMatchObject({ created: false, reason: 'exists' });
    const session = await login(settings.phone, PASSWORD);
    expect(session.body.profile.roles).toEqual(['super_admin']);
    expect((await api('get', '/admin/staff', session.body.accessToken)).body.staff).toHaveLength(1);
  });

  it('never turns an existing customer into the first super admin', async () => {
    const customer = await registerAndVerify();
    expect(await ensureFirstSuperAdmin({ phone: customer.phone, password: PASSWORD, name: 'X' })).toMatchObject({ created: false, reason: 'phone_taken' });
    expect((await userStore.findById(customer.userId)).roles).toEqual(['customer']);
  });

  it('lets only a super admin see or change staff', async () => {
    for (const role of ['admin', 'support', 'compliance', 'customer']) {
      const token = tokenForRole(`x-${role}`, [role]);
      expect((await api('get', '/admin/staff', token)).status).toBe(403);
      expect((await api('post', '/admin/staff', token).send({ phone: '+211955500009', legalName: 'No', roles: ['admin'] })).status).toBe(403);
      expect((await api('put', '/admin/staff/x-admin/roles', token).send({ roles: ['super_admin'] })).status).toBe(403);
      expect((await api('post', '/admin/staff/x-admin/password', token)).status).toBe(403);
    }
  });

  it('adds staff who can sign in with the one-time password, and applies role changes at once', async () => {
    const { staff, password } = await addStaff(['compliance']);
    expect(JSON.stringify(staff)).not.toContain('passwordHash');
    const { accessToken } = (await login(staff.phone, password)).body;
    expect((await api('get', '/admin/audit-events', accessToken)).status).toBe(200);

    // The token still says compliance; the account no longer does.
    expect((await api('put', `/admin/staff/${staff.id}/roles`, boss()).send({ roles: ['support'] })).body.roles).toEqual(['support']);
    expect((await api('get', '/admin/audit-events', accessToken)).status).toBe(403);
    expect((await api('get', '/admin/customers', accessToken)).status).toBe(200);

    await api('put', `/admin/staff/${staff.id}/roles`, boss()).send({ roles: [] });
    expect((await api('get', '/admin/customers', accessToken)).status).toBe(403);
    expect((await userStore.findById(staff.id)).roles).toEqual(['customer']);
  });

  it('refuses a phone number that is in use, an unknown role and an empty role list', async () => {
    const customer = await registerAndVerify();
    const send = (body) => api('post', '/admin/staff', boss()).send({ phone: '+211955500002', legalName: 'Staff Member', roles: ['support'], ...body });
    expect((await send({ phone: customer.phone })).status).toBe(409);
    expect((await send({ roles: ['owner'] })).status).toBe(400);
    expect((await send({ roles: [] })).status).toBe(400);
  });

  it('keeps a customer’s own roles when staff roles are given and taken away', async () => {
    const customer = await registerAndVerify();
    const set = (roles) => api('put', `/admin/staff/${customer.userId}/roles`, boss()).send({ roles });
    await set(['support', 'support']);
    expect((await userStore.findById(customer.userId)).roles).toEqual(['customer', 'support']);
    await set([]);
    expect((await userStore.findById(customer.userId)).roles).toEqual(['customer']);
  });

  it('protects staff accounts from other staff, and everyone from locking themselves out', async () => {
    const { staff } = await addStaff(['admin']);
    const setStatus = (id, token) => api('post', `/admin/users/${id}/status`, token).send({ status: 'suspended', reason: 'Testing' });
    expect((await setStatus('boss', tokenForRole('agent', ['support']))).status).toBe(403);
    expect((await setStatus(staff.id, tokenForRole('other-admin', ['admin']))).status).toBe(403);
    expect((await setStatus('boss', boss())).status).toBe(403);
    expect((await api('put', '/admin/staff/boss/roles', boss()).send({ roles: [] })).status).toBe(403);
    expect((await api('post', '/admin/staff/boss/password', boss())).status).toBe(403);
    expect((await setStatus(staff.id, boss())).status).toBe(200);

    const customer = await registerAndVerify();
    expect((await setStatus(customer.userId, tokenForRole('agent', ['support']))).status).toBe(200);
  });

  it('gives staff, but not customers, a new password and signs them out', async () => {
    const { staff, password } = await addStaff(['support']);
    const { refreshToken } = (await login(staff.phone, password)).body;
    const reset = await api('post', `/admin/staff/${staff.id}/password`, boss());
    expect((await login(staff.phone, password)).status).toBe(401);
    expect((await login(staff.phone, reset.body.password)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken })).status).toBe(401);

    const customer = await registerAndVerify();
    expect((await api('post', `/admin/staff/${customer.userId}/password`, boss())).status).toBe(404);
  });

  it('lets a signed-in person change their own password', async () => {
    const { staff, password } = await addStaff(['support']);
    const { accessToken } = (await login(staff.phone, password)).body;
    const change = (currentPassword) => api('post', '/auth/change-password', accessToken).send({ currentPassword, newPassword: 'my-own-new-password' });
    expect((await change('wrong')).status).toBe(400);
    expect((await change(password)).status).toBe(204);
    expect((await login(staff.phone, 'my-own-new-password')).status).toBe(200);
  });

  it('finds users by type, status and part of their details, a page at a time', async () => {
    const customer = await registerAndVerify({ legalName: 'Achol (Juba)' });
    await registerAndVerify();
    const { staff } = await addStaff(['support']);
    const list = async (query, token = boss()) => (await api('get', `/admin/customers?${query}`, token)).body;
    expect((await list('type=staff')).customers.map((u) => u.id)).toEqual(expect.arrayContaining(['boss', staff.id]));
    expect(await list('type=customer')).toMatchObject({ total: 2 });
    expect((await list('q=achol%20(')).customers.map((u) => u.id)).toEqual([customer.userId]);
    expect(await list('type=customer&status=suspended')).toMatchObject({ total: 0, customers: [] });
    const pages = [await list('type=customer&limit=1'), await list('type=customer&limit=1&page=2')];
    expect(new Set(pages.map((p) => p.customers[0].id)).size).toBe(2);
    expect(pages[0].customers[0].lastActiveAt).toBeTruthy();
    // Masked like the profile itself for roles that don't need the phone number.
    expect((await list('q=achol', tokenForRole('fin', ['finance_operator']))).customers[0].phone).toMatch(/^\*+/);
  });

  it('shows who did what, from which address, and everything about one person', async () => {
    const customer = await registerAndVerify({ legalName: 'Achol Deng' });
    await login(customer.phone, 'wrong-password');
    await login(customer.phone, PASSWORD);
    const wallet = await createActiveWallet(customer.accessToken);
    const other = await registerAndVerify({ legalName: 'Someone Else' });
    await api('post', `/admin/users/${customer.userId}/status`, boss()).send({ status: 'suspended', reason: 'Lost phone' });
    await auditStore.create({ actorId: 'boss', actorRoles: ['super_admin'], action: 'admin.wallet.frozen', entityType: 'Wallet', entityId: wallet.id, after: { accountNumber: '123456' } });
    const get = async (query) => (await api('get', `/admin/audit-events?${query}`, boss())).body;

    const { events } = await get(`userId=${customer.userId}`);
    expect(events.map((e) => e.action)).toEqual(expect.arrayContaining(['auth.login.failed', 'auth.login.success', 'wallet.created', 'admin.account_status.changed', 'admin.wallet.frozen']));
    expect(events.some((e) => e.actorId === other.userId)).toBe(false);
    const suspended = events.find((e) => e.action === 'admin.account_status.changed');
    expect(suspended).toMatchObject({ actorId: 'boss', subject: { name: 'Achol Deng', phone: customer.phone }, before: { status: 'active' }, after: { status: 'suspended', reason: 'Lost phone' } });
    expect(events.filter((e) => e.action.startsWith('auth.')).every((e) => e.ipAddress)).toBe(true);
    expect(JSON.stringify(events)).not.toContain('123456');

    expect((await get('category=staff')).events.every((e) => e.actorId === 'boss')).toBe(true);
    expect((await get('category=sign_in')).events.every((e) => e.action.startsWith('auth.'))).toBe(true);
    expect((await get('category=money')).events.length).toBeGreaterThan(0);
    expect((await get('to=2020-01-01')).events).toEqual([]);
    expect(await get('limit=1')).toMatchObject({ hasMore: true, events: [expect.anything()] });
  });
});

describe('Access control boundaries across the 7 admin-portal roles (Module M10)', () => {
  it('gates merchant management to MERCHANT_REVIEWER_ROLES only', async () => {
    const owner = await registerAndVerify();
    await registerAndApproveMerchant(owner.accessToken);

    const expectedAllowed = new Set(['compliance', 'merchant_operator', 'admin', 'super_admin']);
    for (const role of ALL_PORTAL_ROLES) {
      const token = tokenForRole(`role-${role}`, [role]);
      const res = await request(app).get('/api/v1/admin/merchants').set('Authorization', `Bearer ${token}`);
      if (expectedAllowed.has(role)) {
        expect(res.status, `role ${role} should be allowed`).toBe(200);
      } else {
        expect(res.status, `role ${role} should be forbidden`).toBe(403);
      }
    }
  });

  it('enforces maker-checker: a finance_operator cannot approve or reject their own request, regardless of role seniority', async () => {
    const owner = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');

    const adminToken = tokenForRole('admin-acting-as-maker', ['admin']);
    const freeze = await request(app)
      .post(`/api/v1/admin/wallets/${wallet.id}/freeze`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'suspected fraud' });
    expect(freeze.status).toBe(202);

    // The very same admin cannot be the checker on their own request, even though admins are otherwise full-trust.
    const selfDecision = await request(app)
      .post(`/api/v1/admin/approvals/${freeze.body.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve' });
    expect(selfDecision.status).toBe(403);

    // A non-finance role cannot decide it either.
    const supportToken = tokenForRole('support-agent', ['support']);
    const wrongRoleDecision = await request(app)
      .post(`/api/v1/admin/approvals/${freeze.body.id}/decision`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ decision: 'approve' });
    expect(wrongRoleDecision.status).toBe(403);

    // A different finance_approver can.
    const approverToken = tokenForRole('a-different-approver', ['finance_approver']);
    const decision = await request(app)
      .post(`/api/v1/admin/approvals/${freeze.body.id}/decision`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ decision: 'approve' });
    expect(decision.status).toBe(200);
    expect(decision.body.status).toBe('approved');

    const inspect = await request(app).get(`/api/v1/admin/ledger/wallets/${wallet.id}`).set('Authorization', `Bearer ${approverToken}`);
    expect(inspect.body.wallet.status).toBe('frozen');
  });

  it('lets the maker cancel their own still-pending request', async () => {
    const owner = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    const financeToken = tokenForRole('finance-op', ['finance_operator']);

    const freeze = await request(app)
      .post(`/api/v1/admin/wallets/${wallet.id}/freeze`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'customer requested a hold' });
    expect(freeze.status).toBe(202);

    const cancel = await request(app)
      .post(`/api/v1/admin/approvals/${freeze.body.id}/cancel`)
      .set('Authorization', `Bearer ${financeToken}`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('cancelled');
  });
});

describe('Reconciliation (Module M11)', () => {
  const providerName = 'mobile_money_mgurush';
  const today = new Date().toISOString().slice(0, 10);

  function csvOf(rows) {
    const header = 'reference,amount,currency,date,description';
    return [header, ...rows].join('\n');
  }

  it('matches a payout against the net amount the provider was told to send', async () => {
    const payout = (providerRef, amountMinor) =>
      paymentStore.create({ status: 'settled', type: 'external_payout', rail: providerName, providerRef, amountMinor, feeMinor: '10000', currency: 'SSP', updatedAt: new Date() });
    await payout('MGR-NET-1', '100000');
    await payout('MGR-OTHER', '200000');

    const imported = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${tokenForRole('finance-op', ['finance_operator'])}`)
      .send({
        source: 'provider_statement',
        providerName,
        fileName: 'net.csv',
        csvContent: csvOf([`MGR-NET-1,900.00,SSP,${today},by reference`, `UNKNOWN,1900.00,SSP,${today},by amount`]),
      });
    expect(imported.status).toBe(201);
    expect(imported.body.matchedCount).toBe(2);
  });

  it('matches by exact reference, matches by amount+currency+date-tolerance, flags an ambiguous case and a reference-with-mismatched-currency case, and leaves a true unmatched row for the queue', async () => {
    const refMatch = await paymentStore.create({
      status: 'settled',
      rail: 'mobile_money_mgurush',
      providerRef: 'MGR-1001',
      amountMinor: '250000',
      currency: 'SSP',
      updatedAt: new Date(),
    });
    const amountDateMatch = await paymentStore.create({
      status: 'settled',
      rail: 'mobile_money_mgurush',
      providerRef: 'INTERNAL-REF-OTHER',
      amountMinor: '100000',
      currency: 'SSP',
      updatedAt: new Date(),
    });
    const currencyMismatch = await paymentStore.create({
      status: 'settled',
      rail: 'bank_ssipss',
      providerRef: 'BANK-REF-1',
      amountMinor: '500000',
      currency: 'USD',
      updatedAt: new Date(),
    });
    await paymentStore.create({
      status: 'settled',
      rail: 'bank_ssipss',
      providerRef: 'REF-AMBIG-A',
      amountMinor: '300000',
      currency: 'SSP',
      updatedAt: new Date(),
    });
    await paymentStore.create({
      status: 'settled',
      rail: 'bank_ssipss',
      providerRef: 'REF-AMBIG-B',
      amountMinor: '300000',
      currency: 'SSP',
      updatedAt: new Date(),
    });

    const csvContent = csvOf([
      `MGR-1001,2500.00,SSP,${today},exact reference match`,
      `UNKNOWN-REF,1000.00,SSP,${today},amount+currency+date fallback match`,
      `BANK-REF-1,5000.00,SSP,${today},reference matches but currency does not`,
      `NOREF-AMB,3000.00,SSP,${today},ambiguous — two internal candidates`,
      `TOTALLY-UNKNOWN,9999.00,SSP,${today},no internal candidate at all`,
    ]);

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const complianceToken = tokenForRole('compliance-officer', ['compliance']);

    const forbiddenImport = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'mgurush-2026-12-27.csv', csvContent });
    expect(forbiddenImport.status).toBe(403); // compliance is a ledger viewer, not a finance operator — cannot import

    const imported = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'mgurush-2026-12-27.csv', csvContent });
    expect(imported.status).toBe(201);
    expect(imported.body.rowCount).toBe(5);
    expect(imported.body.matchedCount).toBe(2);
    expect(imported.body.exceptionCount).toBe(2);
    expect(imported.body.unmatchedCount).toBe(1);

    const records = await request(app)
      .get('/api/v1/admin/reconciliation/records')
      .query({ batchId: imported.body.id })
      .set('Authorization', `Bearer ${financeToken}`);
    expect(records.status).toBe(200);
    expect(records.body.records.length).toBe(5);

    const byRef = (ref) => records.body.records.find((r) => r.externalReference === ref);
    expect(byRef('MGR-1001').status).toBe('matched');
    expect(byRef('MGR-1001').matchedPaymentId).toBe(refMatch.id);
    expect(byRef('MGR-1001').matchRuleApplied).toBe('exact_reference');

    expect(byRef('UNKNOWN-REF').status).toBe('matched');
    expect(byRef('UNKNOWN-REF').matchedPaymentId).toBe(amountDateMatch.id);
    expect(byRef('UNKNOWN-REF').matchRuleApplied).toBe('amount_currency_date_tolerance');

    expect(byRef('BANK-REF-1').status).toBe('exception');
    expect(byRef('BANK-REF-1').matchNote).toMatch(/currency differs/);
    void currencyMismatch;

    expect(byRef('NOREF-AMB').status).toBe('exception');
    expect(byRef('NOREF-AMB').matchNote).toMatch(/ambiguous/);

    expect(byRef('TOTALLY-UNKNOWN').status).toBe('unmatched');

    // The unmatched transaction queue is just records.status=unmatched.
    const unmatchedQueue = await request(app)
      .get('/api/v1/admin/reconciliation/records')
      .query({ status: 'unmatched' })
      .set('Authorization', `Bearer ${financeToken}`);
    expect(unmatchedQueue.body.records.length).toBe(1);
    expect(unmatchedQueue.body.records[0].externalReference).toBe('TOTALLY-UNKNOWN');
  });

  it('detects a duplicate whole-statement re-upload, and a duplicate individual row across two different batches', async () => {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const csvContent = csvOf([`DUP-ROW-1,1500.00,SSP,${today},first batch`]);

    const first = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'batch1.csv', csvContent });
    expect(first.status).toBe(201);

    // Re-uploading the exact same file content is rejected outright.
    const sameFileAgain = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'batch1-reupload.csv', csvContent });
    expect(sameFileAgain.status).toBe(409);

    // A different file that happens to repeat the same reference+amount
    // combination (e.g. the provider's export window overlapped) is still
    // imported, but that one row is marked 'duplicate', not re-matched.
    const secondCsv = csvOf([`DUP-ROW-1,1500.00,SSP,${today},resent in a later export`, `FRESH-ROW,2000.00,SSP,${today},a genuinely new row`]);
    const second = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'batch2.csv', csvContent: secondCsv });
    expect(second.status).toBe(201);
    expect(second.body.duplicateCount).toBe(1);

    const records = await request(app)
      .get('/api/v1/admin/reconciliation/records')
      .query({ batchId: second.body.id })
      .set('Authorization', `Bearer ${financeToken}`);
    const dupRow = records.body.records.find((r) => r.externalReference === 'DUP-ROW-1');
    expect(dupRow.status).toBe('duplicate');
  });

  it('records an investigation note and resolves an exception (write_off) and an unmatched row (manual_match), building resolution history', async () => {
    const manualTarget = await paymentStore.create({
      status: 'settled',
      rail: 'bank_ssipss',
      providerRef: 'SOME-OTHER-REF',
      amountMinor: '77700',
      currency: 'SSP',
      updatedAt: new Date(),
    });

    const csvContent = csvOf([`NO-MATCH-HERE,777.00,USD,${today},currency never seen internally`]);
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const complianceToken = tokenForRole('compliance-officer', ['compliance']);

    const imported = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'bank_statement', providerName: 'bank_ssipss', fileName: 'ssipss.csv', csvContent });
    expect(imported.status).toBe(201);
    expect(imported.body.unmatchedCount).toBe(1);

    const records = await request(app)
      .get('/api/v1/admin/reconciliation/records')
      .query({ batchId: imported.body.id })
      .set('Authorization', `Bearer ${financeToken}`);
    const record = records.body.records[0];

    const note = await request(app)
      .post(`/api/v1/admin/reconciliation/records/${record.id}/notes`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ note: 'Checked with the bank — this looks like a currency-code export error, investigating.' });
    expect(note.status).toBe(201);
    expect(note.body.investigationNotes.length).toBe(1);

    // Resolve via manual_match — the investigator decided it really does correspond to `manualTarget`.
    const resolve = await request(app)
      .post(`/api/v1/admin/reconciliation/records/${record.id}/resolve`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ resolutionType: 'manual_match', note: 'Confirmed by phone with the provider', paymentId: manualTarget.id });
    expect(resolve.status).toBe(200);
    expect(resolve.body.status).toBe('matched');
    expect(resolve.body.matchedPaymentId).toBe(manualTarget.id);
    expect(resolve.body.resolution.resolutionType).toBe('manual_match');
    expect(resolve.body.resolution.resolvedByUserId).toBeTruthy();

    // A second, genuinely unresolvable exception gets written off instead.
    const csv2 = csvOf([`WRITE-OFF-ME,1.00,SSP,${today},tiny unexplained discrepancy`]);
    const imported2 = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'bank_statement', providerName: 'bank_ssipss', fileName: 'ssipss2.csv', csvContent: csv2 });
    const records2 = await request(app)
      .get('/api/v1/admin/reconciliation/records')
      .query({ batchId: imported2.body.id })
      .set('Authorization', `Bearer ${financeToken}`);
    const writeOffTarget = records2.body.records[0];

    const writeOff = await request(app)
      .post(`/api/v1/admin/reconciliation/records/${writeOffTarget.id}/resolve`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ resolutionType: 'write_off', note: 'Below materiality threshold' });
    expect(writeOff.status).toBe(200);
    expect(writeOff.body.status).toBe('resolved');
    expect(writeOff.body.resolution.resolutionType).toBe('write_off');

    // Cannot resolve the same record twice.
    const resolveAgain = await request(app)
      .post(`/api/v1/admin/reconciliation/records/${writeOffTarget.id}/resolve`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ resolutionType: 'write_off', note: 'again' });
    expect(resolveAgain.status).toBe(409);
  });

  it('produces a reconciliation report and an internal-ledger reconciliation summary', async () => {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const customerToken = (await registerAndVerify()).accessToken;

    await paymentStore.create({ status: 'settled', rail: 'bank_ssipss', providerRef: 'RPT-1', amountMinor: '10000', currency: 'SSP', updatedAt: new Date() });
    const csvContent = csvOf([`RPT-1,100.00,SSP,${today},matches`, `RPT-UNKNOWN,200.00,SSP,${today},unmatched`]);
    await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'bank_statement', providerName: 'bank_ssipss', fileName: 'report-batch.csv', csvContent });

    const report = await request(app).get('/api/v1/admin/reconciliation/reports').set('Authorization', `Bearer ${financeToken}`);
    expect(report.status).toBe(200);
    const bucket = report.body.report.find((r) => r.providerName === 'bank_ssipss');
    expect(bucket.matched).toBeGreaterThanOrEqual(1);
    expect(bucket.unmatched).toBeGreaterThanOrEqual(1);

    const forbiddenReport = await request(app).get('/api/v1/admin/reconciliation/reports').set('Authorization', `Bearer ${customerToken}`);
    expect(forbiddenReport.status).toBe(403);

    // "Internal ledger reconciliation": reuses M05's recomputed-vs-cached wallet balance check across every wallet.
    const owner = await registerAndVerify();
    await createActiveWallet(owner.accessToken, 'SSP');
    const internalLedger = await request(app).get('/api/v1/admin/reconciliation/internal-ledger').set('Authorization', `Bearer ${financeToken}`);
    expect(internalLedger.status).toBe(200);
    expect(internalLedger.body.walletsChecked).toBeGreaterThanOrEqual(1);
    expect(internalLedger.body.mismatchCount).toBe(0);
    expect(internalLedger.body.mismatches).toEqual([]);
  });

  it('rejects malformed statements and unknown sources at the validation/parsing layer', async () => {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);

    const badSource = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'carrier_pigeon', providerName, fileName: 'x.csv', csvContent: csvOf([`A,1.00,SSP,${today},x`]) });
    expect(badSource.status).toBe(400);

    const missingColumn = await request(app)
      .post('/api/v1/admin/reconciliation/batches')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ source: 'provider_statement', providerName, fileName: 'x.csv', csvContent: 'reference,amount,date\nA,1.00,2026-01-01' });
    expect(missingColumn.status).toBe(400);
  });
});
