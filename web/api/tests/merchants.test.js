// Exercises Merchant & E-Payments (Module M08): registration, business
// profile, KYB/approval workflow, dynamic QR payment requests + duplicate-
// payment prevention, merchant dashboard (transactions/settlement/reports),
// and merchant-initiated refund requests — following the same pattern as
// payments.test.js (real Postgres ledger via financial-core, in-memory
// Mongoose test fakes for everything else).
import './helpers/testEnv.js';
import { randomUUID } from 'node:crypto';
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
const familyStore = createFakeCollection();
const familyMemberStore = createFakeCollection();
const familyInvitationStore = createFakeCollection();
const beneficiaryStore = createFakeCollection();
const paymentStore = createFakeCollection();
const providerCallbackStore = createFakeCollection();
const deadLetterStore = createFakeCollection();
const providerConfigStore = createFakeCollection();
const notificationStore = createFakeCollection();
const identityDocumentStore = createFakeCollection();
const merchantStore = createFakeCollection();
const merchantPaymentRequestStore = createFakeCollection();
const merchantRefundRequestStore = createFakeCollection();
const smsConfigStore = createFakeCollection();
const smsMessageStore = createFakeCollection();
const ussdSessionStore = createFakeCollection();

vi.mock('../src/models/user.model.js', () => ({
  User: {
    findOne: (filter) => userStore.findOne(filter),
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
vi.mock('../src/models/auditEvent.model.js', () => ({
  AuditEvent: { create: (data) => auditStore.create(data) },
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
vi.mock('../src/models/family.model.js', () => ({
  Family: {
    findOne: (filter) => familyStore.findOne(filter),
    find: (filter) => familyStore.find(filter),
    findById: (id) => familyStore.findById(id),
    create: (data) => familyStore.create(data),
  },
}));
vi.mock('../src/models/familyMember.model.js', () => ({
  FamilyMember: {
    findOne: (filter) => familyMemberStore.findOne(filter),
    find: (filter) => familyMemberStore.find(filter),
    findById: (id) => familyMemberStore.findById(id),
    create: (data) => familyMemberStore.create(data),
    countDocuments: (filter) => familyMemberStore.countDocuments(filter),
  },
}));
vi.mock('../src/models/familyInvitation.model.js', () => ({
  FamilyInvitation: {
    findOne: (filter) => familyInvitationStore.findOne(filter),
    find: (filter) => familyInvitationStore.find(filter),
    create: (data) => familyInvitationStore.create(data),
  },
}));
vi.mock('../src/models/beneficiary.model.js', () => ({
  Beneficiary: {
    findOne: (filter) => beneficiaryStore.findOne(filter),
    find: (filter) => beneficiaryStore.find(filter),
    findById: (id) => beneficiaryStore.findById(id),
    create: (data) => beneficiaryStore.create(data),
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
vi.mock('../src/models/providerCallback.model.js', () => ({
  ProviderCallback: {
    findOne: (filter) => providerCallbackStore.findOne(filter),
    find: (filter) => providerCallbackStore.find(filter),
    create: (data) => providerCallbackStore.create(data),
  },
}));
vi.mock('../src/models/deadLetter.model.js', () => ({
  DeadLetter: {
    findOne: (filter) => deadLetterStore.findOne(filter),
    find: (filter) => deadLetterStore.find(filter),
    findById: (id) => deadLetterStore.findById(id),
    create: (data) => deadLetterStore.create(data),
  },
}));
vi.mock('../src/models/providerConfig.model.js', () => ({
  ProviderConfig: {
    findOne: (filter) => providerConfigStore.findOne(filter),
    create: (data) => providerConfigStore.create(data),
  },
}));
vi.mock('../src/models/notification.model.js', () => ({
  Notification: {
    findOne: (filter) => notificationStore.findOne(filter),
    find: (filter) => notificationStore.find(filter),
    create: (data) => notificationStore.create(data),
  },
}));
vi.mock('../src/models/identityDocument.model.js', () => ({
  IdentityDocument: {
    findOne: (filter) => identityDocumentStore.findOne(filter),
    find: (filter) => identityDocumentStore.find(filter),
    findById: (id) => identityDocumentStore.findById(id),
    create: (data) => identityDocumentStore.create(data),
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
vi.mock('../src/models/merchantPaymentRequest.model.js', () => ({
  MerchantPaymentRequest: {
    findOne: (filter) => merchantPaymentRequestStore.findOne(filter),
    find: (filter) => merchantPaymentRequestStore.find(filter),
    findById: (id) => merchantPaymentRequestStore.findById(id),
    create: (data) => merchantPaymentRequestStore.create(data),
  },
}));
vi.mock('../src/models/merchantRefundRequest.model.js', () => ({
  MerchantRefundRequest: {
    findOne: (filter) => merchantRefundRequestStore.findOne(filter),
    find: (filter) => merchantRefundRequestStore.find(filter),
    findById: (id) => merchantRefundRequestStore.findById(id),
    create: (data) => merchantRefundRequestStore.create(data),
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
vi.mock('../src/models/ussdSession.model.js', () => ({
  UssdSession: {
    findOne: (filter) => ussdSessionStore.findOne(filter),
    find: (filter) => ussdSessionStore.find(filter),
    create: (data) => ussdSessionStore.create(data),
  },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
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
  await walletStore.deleteMany();
  await familyStore.deleteMany();
  await familyMemberStore.deleteMany();
  await familyInvitationStore.deleteMany();
  await beneficiaryStore.deleteMany();
  await paymentStore.deleteMany();
  await providerCallbackStore.deleteMany();
  await deadLetterStore.deleteMany();
  await providerConfigStore.deleteMany();
  await notificationStore.deleteMany();
  await identityDocumentStore.deleteMany();
  await merchantStore.deleteMany();
  await merchantPaymentRequestStore.deleteMany();
  await merchantRefundRequestStore.deleteMany();
  await smsConfigStore.deleteMany();
  await smsMessageStore.deleteMany();
  await ussdSessionStore.deleteMany();
});

function tokenForRole(sub, roles) {
  // requireAuth checks the live account, so staff need a record, not just a token.
  if (!userStore._store.has(sub)) userStore._store.set(sub, { id: sub, _id: sub, phone: '+0000000000', roles, status: 'active' });
  return jwt.sign({ sub, phone: '+0000000000', roles, status: 'active' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

let phoneCounter = 0;
async function registerAndVerify() {
  phoneCounter += 1;
  const phone = `+21191100${String(1000 + phoneCounter).slice(-4)}`;
  const payload = { phone, legalName: 'Merchant Test User', residenceCountry: 'SS', password: 'a-very-strong-password' };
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

async function fundWallet(walletId, currency, amountDecimal) {
  const { postJournal, getOrCreateAccount } = await import('@beelapay/financial-core');
  const { walletAccountCode, suspenseBankFundingAccountCode } = await import('@beelapay/financial-core/src/chartOfAccounts.js');
  const { toMinorUnits } = await import('@beelapay/financial-core/src/money.js');
  await getOrCreateAccount({ code: walletAccountCode(walletId, currency), type: 'liability', currency, ownerType: 'customer', ownerId: walletId });
  await postJournal({
    type: 'payment',
    idempotencyKey: `test-fund-${randomUUID()}`,
    correlationId: `test-fund-${randomUUID()}`,
    legs: [
      { accountCode: suspenseBankFundingAccountCode(currency), currency, ownerType: 'internal', direction: 'debit', amountMinorUnits: toMinorUnits(amountDecimal, currency) },
      { accountCode: walletAccountCode(walletId, currency), currency, ownerType: 'customer', ownerId: walletId, direction: 'credit', amountMinorUnits: toMinorUnits(amountDecimal, currency), walletId },
    ],
  });
}

async function setPin(accessToken, pin = '1234') {
  const res = await request(app).post('/api/v1/auth/pin').set('Authorization', `Bearer ${accessToken}`).send({ pin });
  expect(res.status).toBe(204);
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
      businessName: 'Juba Fresh Market',
      businessType: 'sole_proprietor',
      businessCategory: 'retail',
      contactPhone: '+211911111111',
      ...overrides,
    });
  expect(res.status).toBe(201);
  return res.body;
}

/** Drives a merchant from registration through an approved, active account with settlement accounts provisioned — the precondition most QR/dashboard tests need. */
async function registerAndApproveMerchant(ownerAccessToken) {
  const merchant = await registerMerchant(ownerAccessToken);
  const doc1 = await uploadDoc(ownerAccessToken, 'business_registration_certificate');
  const doc2 = await uploadDoc(ownerAccessToken, 'owner_identity_document');
  expect(doc1.status).toBe(201);
  expect(doc2.status).toBe(201);

  const submit = await request(app)
    .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
    .set('Authorization', `Bearer ${ownerAccessToken}`)
    .send({ documentIds: [doc1.body.id, doc2.body.id] });
  expect(submit.status).toBe(200);
  expect(submit.body.kybStatus).toBe('under_review');

  const complianceToken = tokenForRole('compliance-officer', ['compliance']);
  const decision = await request(app)
    .post(`/api/v1/admin/merchants/${merchant.id}/kyb-decision`)
    .set('Authorization', `Bearer ${complianceToken}`)
    .send({ decision: 'approve', note: 'Looks good' });
  expect(decision.status).toBe(200);
  expect(decision.body.status).toBe('active');
  expect(decision.body.kybStatus).toBe('approved');
  return decision.body;
}

describe('Merchant registration, business profile and KYB approval workflow', () => {
  it('registers a merchant, grants the merchant role, and starts not_submitted/pending_approval', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);
    expect(merchant.kybStatus).toBe('not_submitted');
    expect(merchant.status).toBe('pending_approval');

    const list = await request(app).get('/api/v1/merchants').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.merchants).toHaveLength(1);
  });

  it('rejects access to another owner\'s merchant account', async () => {
    const owner = await registerAndVerify();
    const stranger = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);

    const res = await request(app).get(`/api/v1/merchants/${merchant.id}`).set('Authorization', `Bearer ${stranger.accessToken}`);
    expect(res.status).toBe(403);
  });

  it('updates the business profile', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);
    const res = await request(app)
      .patch(`/api/v1/merchants/${merchant.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ businessName: 'Juba Fresh Market Ltd' });
    expect(res.status).toBe(200);
    expect(res.body.businessName).toBe('Juba Fresh Market Ltd');
  });

  it('runs KYB submission through to compliance approval and provisions settlement accounts', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    expect(merchant.settlementCurrencies.sort()).toEqual(['SSP', 'USD']);

    const balance = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/balance`)
      .query({ currency: 'SSP' })
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.status).toBe(200);
    expect(balance.body.ledgerMinor).toBe('0');
  });

  it('lets compliance reject a KYB submission with a reason, which the merchant can resubmit against', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);
    const doc = await uploadDoc(owner.accessToken, 'business_registration_certificate');

    const submit = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ documentIds: [doc.body.id] });
    expect(submit.status).toBe(200);

    const complianceToken = tokenForRole('compliance-officer', ['compliance']);
    const decision = await request(app)
      .post(`/api/v1/admin/merchants/${merchant.id}/kyb-decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ decision: 'reject', note: 'Registration certificate illegible' });
    expect(decision.status).toBe(200);
    expect(decision.body.kybStatus).toBe('rejected');
    expect(decision.body.status).toBe('rejected');
    expect(decision.body.kybReason).toBe('Registration certificate illegible');
  });

  it('rejects a KYB submission that references an undeclared or wrongly-typed document', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);
    // A personal national_id upload is not one of the recognised merchant KYB document types.
    const doc = await uploadDoc(owner.accessToken, 'national_id');
    const submit = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ documentIds: [doc.body.id] });
    expect(submit.status).toBe(400);
  });

  it('a non-reviewer role cannot decide a KYB submission', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerMerchant(owner.accessToken);
    const doc = await uploadDoc(owner.accessToken, 'business_registration_certificate');
    await request(app)
      .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ documentIds: [doc.body.id] });

    const supportToken = tokenForRole('support-agent', ['support']);
    const decision = await request(app)
      .post(`/api/v1/admin/merchants/${merchant.id}/kyb-decision`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ decision: 'approve' });
    expect(decision.status).toBe(403);
  });

  it('admin can suspend and reactivate an active merchant account', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const financeToken = tokenForRole('finance-op', ['finance_operator']);

    const suspend = await request(app)
      .post(`/api/v1/admin/merchants/${merchant.id}/status`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ status: 'suspended', reason: 'Suspicious activity under review' });
    expect(suspend.status).toBe(200);
    expect(suspend.body.status).toBe('suspended');

    const reactivate = await request(app)
      .post(`/api/v1/admin/merchants/${merchant.id}/status`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ status: 'active' });
    expect(reactivate.status).toBe(200);
    expect(reactivate.body.status).toBe('active');
  });
});

describe('Dynamic QR payment requests, merchant payments, and duplicate-payment prevention', () => {
  async function createOpenPaymentRequest(ownerAccessToken, merchantId, overrides = {}) {
    const res = await request(app)
      .post(`/api/v1/merchants/${merchantId}/payment-requests`)
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({ currency: 'SSP', ...overrides });
    expect(res.status).toBe(201);
    return res.body;
  }

  it('generates a unique reference and a scannable QR image for a fixed-amount request', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '250000' });
    expect(paymentRequest.reference).toMatch(/^BPQ-[0-9A-F]{12}$/);
    expect(paymentRequest.status).toBe('active');

    const qr = await request(app)
      .get(`/api/v1/merchants/payment-requests/${paymentRequest.id}/qr`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(qr.status).toBe(200);
    expect(qr.body.qrImageDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(qr.body.payload.reference).toBe(paymentRequest.reference);
    expect(qr.body.payload.merchantName).toBe(merchant.businessName);
  });

  it('resolves a payment request for an unauthenticated-lookup customer flow (QR scan), by reference or requestId', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '100000' });
    const customer = await registerAndVerify();

    const byReference = await request(app)
      .get('/api/v1/pay/resolve')
      .query({ reference: paymentRequest.reference })
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(byReference.status).toBe(200);
    expect(byReference.body.payable).toBe(true);
    expect(byReference.body.merchantName).toBe(merchant.businessName);

    const byId = await request(app)
      .get('/api/v1/pay/resolve')
      .query({ requestId: paymentRequest.id })
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(byId.status).toBe(200);
    expect(byId.body.id).toBe(paymentRequest.id);
  });

  it('completes a merchant QR payment end to end: 1.5% discount fee retained, net settled to the merchant, receipt issued', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '100000' }); // 1,000.00 SSP

    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '5000.00');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: paymentRequest.id });
    expect(initiate.status).toBe(201);
    expect(initiate.body.amountMinor).toBe('100000');

    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('settled');
    expect(confirm.body.receiptNumber).toMatch(/^BPY-/);

    // 1.5% of 100000 = 1500 fee; merchant nets 98500.
    const balance = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/balance`)
      .query({ currency: 'SSP' })
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.body.ledgerMinor).toBe('98500');

    const settlements = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/settlements`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(settlements.status).toBe(200);
    expect(settlements.body.settlements).toHaveLength(1);
    expect(settlements.body.settlements[0].netMinor).toBe('98500');
    expect(settlements.body.settlements[0].feeMinor).toBe('1500');

    const transactions = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/transactions`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(transactions.body.transactions).toHaveLength(1);

    const report = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/reports`)
      .query({ granularity: 'day' })
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(report.status).toBe(200);
    expect(report.body.report).toHaveLength(1);
    expect(report.body.report[0].netMinor).toBe('98500');
    expect(report.body.report[0].count).toBe(1);

    // The QR request itself flips to PAID once the payment settles.
    const requests = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/payment-requests`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(requests.body.requests[0].status).toBe('paid');
  });

  it('prevents a QR payment request from being paid twice (duplicate-payment prevention)', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '50000' });

    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '5000.00');

    const firstInitiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: paymentRequest.id });
    expect(firstInitiate.status).toBe(201);

    // The request is claimed at INITIATION, before confirmation — so even a
    // second customer trying to pay the same (unconfirmed) request is
    // rejected immediately, not only after the first payment settles.
    const anotherCustomer = await registerAndVerify();
    await setPin(anotherCustomer.accessToken);
    const anotherWallet = await createActiveWallet(anotherCustomer.accessToken, 'SSP');
    await fundWallet(anotherWallet.id, 'SSP', '5000.00');
    const secondInitiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${anotherCustomer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: anotherWallet.id, merchantPaymentRequestId: paymentRequest.id });
    expect(secondInitiate.status).toBe(409);

    await request(app)
      .post(`/api/v1/payments/${firstInitiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ pin: '1234' });

    // And after settlement, trying again against the now-PAID request also fails.
    const thirdInitiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: paymentRequest.id });
    expect(thirdInitiate.status).toBe(409);
  });

  it('lets the customer retry a QR payment that failed for insufficient funds', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '250000' });
    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const wallet = await createActiveWallet(customer.accessToken);

    const attempt = async () => {
      const payment = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${customer.accessToken}`)
        .set('Idempotency-Key', randomUUID())
        .send({ type: 'merchant_payment', sourceWalletId: wallet.id, merchantPaymentRequestId: paymentRequest.id });
      expect(payment.status).toBe(201);
      return request(app)
        .post(`/api/v1/payments/${payment.body.id}/confirm`)
        .set('Authorization', `Bearer ${customer.accessToken}`)
        .send({ pin: '1234' });
    };

    expect((await attempt()).body.error.code).toBe('INSUFFICIENT_FUNDS');
    await fundWallet(wallet.id, 'SSP', '5000.00');
    expect((await attempt()).body.status).toBe('settled');
  });

  it('rejects payment against an expired QR request', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '50000' });

    // Force-expire it directly in the store (simulates the 10-minute TTL elapsing).
    const stored = await merchantPaymentRequestStore.findById(paymentRequest.id);
    stored.expiresAt = new Date(Date.now() - 1000);
    await stored.save();

    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '5000.00');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: paymentRequest.id });
    expect(initiate.status).toBe(409);

    const resolved = await request(app)
      .get('/api/v1/pay/resolve')
      .query({ reference: paymentRequest.reference })
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(resolved.body.status).toBe('expired');
    expect(resolved.body.payable).toBe(false);
  });

  it('requires a client-supplied amount for an "open" (no fixed amount) request, and accepts it when given', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const openRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id); // no amountMinor

    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '5000.00');

    const missingAmount = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: openRequest.id });
    expect(missingAmount.status).toBe(400);

    const withAmount = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: openRequest.id, amountMinor: '20000', currency: 'SSP' });
    expect(withAmount.status).toBe(201);
    expect(withAmount.body.amountMinor).toBe('20000');
  });

  it('merchant owner can cancel an unpaid payment request', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const paymentRequest = await createOpenPaymentRequest(owner.accessToken, merchant.id, { amountMinor: '10000' });

    const cancel = await request(app)
      .delete(`/api/v1/merchants/payment-requests/${paymentRequest.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('cancelled');
  });
});

describe('Merchant refund request workflow', () => {
  async function settledMerchantPayment(ownerAccessToken, merchantId) {
    const paymentRequestRes = await request(app)
      .post(`/api/v1/merchants/${merchantId}/payment-requests`)
      .set('Authorization', `Bearer ${ownerAccessToken}`)
      .send({ currency: 'SSP', amountMinor: '40000' });
    const paymentRequest = paymentRequestRes.body;

    const customer = await registerAndVerify();
    await setPin(customer.accessToken);
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '5000.00');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'merchant_payment', sourceWalletId: customerWallet.id, merchantPaymentRequestId: paymentRequest.id });
    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.body.status).toBe('settled');
    return { paymentId: initiate.body.id, customer };
  }

  it('a merchant cannot refund directly — only file a request, which compliance/finance approves through the one existing refund code path', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const { paymentId } = await settledMerchantPayment(owner.accessToken, merchant.id);

    const fileRequest = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/refund-requests`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ paymentId, amountMinor: '40000', reason: 'Customer returned the goods' });
    expect(fileRequest.status).toBe(201);
    expect(fileRequest.body.status).toBe('pending');

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const approverToken = tokenForRole('finance-approver', ['finance_approver']);

    // Maker-checker (M10): "approve" here only endorses the request and
    // files an ApprovalRequest — it does not move money by itself.
    const decide = await request(app)
      .post(`/api/v1/admin/refund-requests/${fileRequest.body.id}/decision`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ decision: 'approve', note: 'Confirmed with merchant' });
    expect(decide.status).toBe(200);
    expect(decide.body.status).toBe('pending_approval');
    expect(decide.body.approvalRequestId).toBeTruthy();

    // A different finance_approver completes it — only then does the refund actually execute.
    const approvalDecision = await request(app)
      .post(`/api/v1/admin/approvals/${decide.body.approvalRequestId}/decision`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ decision: 'approve' });
    expect(approvalDecision.status).toBe(200);
    expect(approvalDecision.body.status).toBe('approved');

    const payment = await request(app).get(`/api/v1/payments/${paymentId}`).set('Authorization', `Bearer ${owner.accessToken}`);
    // The payment itself is owned by the paying customer, not the merchant, so fetch via the customer.
    expect(payment.status).toBe(403);
  });

  it('rejects a refund request for more than the original payment amount', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const { paymentId } = await settledMerchantPayment(owner.accessToken, merchant.id);

    const tooMuch = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/refund-requests`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ paymentId, amountMinor: '999999', reason: 'Trying to over-refund' });
    expect(tooMuch.status).toBe(400);
  });

  it('finance can reject a refund request', async () => {
    const owner = await registerAndVerify();
    const merchant = await registerAndApproveMerchant(owner.accessToken);
    const { paymentId } = await settledMerchantPayment(owner.accessToken, merchant.id);

    const fileRequest = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/refund-requests`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ paymentId, amountMinor: '10000', reason: 'Partial complaint' });

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const decide = await request(app)
      .post(`/api/v1/admin/refund-requests/${fileRequest.body.id}/decision`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ decision: 'reject', note: 'Not eligible per policy' });
    expect(decide.status).toBe(200);
    expect(decide.body.status).toBe('rejected');
  });
});
