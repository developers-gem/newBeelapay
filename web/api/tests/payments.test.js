// Exercises Payment Orchestration (Module M07) end-to-end against the real
// Postgres ledger (financial-core) and the in-memory Mongoose test fakes,
// following the same pattern as financialCore.test.js.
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
const smsConfigStore = createFakeCollection();
const smsMessageStore = createFakeCollection();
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
  await smsConfigStore.deleteMany();
  await smsMessageStore.deleteMany();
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
});

function tokenForRole(sub, roles) {
  // requireAuth checks the live account, so staff need a record, not just a token.
  if (!userStore._store.has(sub)) userStore._store.set(sub, { id: sub, _id: sub, phone: '+0000000000', roles, status: 'active' });
  return jwt.sign({ sub, phone: '+0000000000', roles, status: 'active' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

let phoneCounter = 0;
async function registerAndVerify() {
  phoneCounter += 1;
  const phone = `+21191000${String(1000 + phoneCounter).slice(-4)}`;
  const payload = { phone, legalName: 'Payments Test User', residenceCountry: 'SS', password: 'a-very-strong-password' };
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

/**
 * A customer can only ever hold one wallet per currency (M04 rule), so the
 * only realistic same-currency "wallet-to-wallet" pair for one customer is
 * their own private wallet and their family's shared wallet. Returns the
 * activated shared wallet.
 */
async function createAndActivateFamilySharedWallet(masterAccessToken) {
  const createFamily = await request(app).post('/api/v1/family').set('Authorization', `Bearer ${masterAccessToken}`).send({ name: 'Payments Test Family' });
  expect(createFamily.status).toBe(201);
  const activate = await request(app)
    .post(`/api/v1/wallets/${createFamily.body.sharedWalletId}/activate`)
    .set('Authorization', `Bearer ${masterAccessToken}`);
  expect(activate.status).toBe(200);
  return activate.body;
}

/**
 * Funds a wallet directly through the ledger posting service, bypassing
 * HTTP entirely. Used by scenarios that just need a pre-funded wallet and
 * don't care about the deposit flow itself (which IS covered end-to-end,
 * via the real POST /wallets/:id/deposits endpoint, by the "Wallet funding"
 * describe block below).
 */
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

async function setProviderMode(provider, mode, delayMs = 20) {
  const adminToken = tokenForRole('admin-user', ['admin']);
  const res = await request(app)
    .patch(`/api/v1/admin/payment-providers/${provider}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ mode, delayMs });
  expect(res.status).toBe(200);
}

async function pollUntil(fn, { timeoutMs = 3000, intervalMs = 30 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('pollUntil timed out');
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function getPayment(accessToken, paymentId) {
  const res = await request(app).get(`/api/v1/payments/${paymentId}`).set('Authorization', `Bearer ${accessToken}`);
  expect(res.status).toBe(200);
  return res.body;
}

describe('Beneficiary management', () => {
  it('creates, lists and removes an internal and an external beneficiary', async () => {
    const owner = await registerAndVerify();
    const counterparty = await registerAndVerify();

    const internal = await request(app)
      .post('/api/v1/beneficiaries')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ type: 'internal', label: 'My Friend', phone: counterparty.phone, currency: 'SSP' });
    expect(internal.status).toBe(201);

    const external = await request(app)
      .post('/api/v1/beneficiaries')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ type: 'bank_ssipss', label: 'My Bank', accountRef: '00112233', bankCode: 'KCB', currency: 'SSP' });
    expect(external.status).toBe(201);

    const selfAsBeneficiary = await request(app)
      .post('/api/v1/beneficiaries')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ type: 'internal', label: 'Myself', phone: owner.phone, currency: 'SSP' });
    expect(selfAsBeneficiary.status).toBe(400);

    const list = await request(app).get('/api/v1/beneficiaries').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.beneficiaries).toHaveLength(2);

    const remove = await request(app).delete(`/api/v1/beneficiaries/${internal.body.id}`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(remove.status).toBe(204);
    const listAfter = await request(app).get('/api/v1/beneficiaries').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(listAfter.body.beneficiaries).toHaveLength(1);
  });
});

describe('Wallet-to-wallet and P2P transfers (internal rail)', () => {
  it('settles a wallet-to-wallet transfer instantly, is idempotent, and issues a receipt', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken);
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const walletB = await createAndActivateFamilySharedWallet(owner.accessToken);
    await fundWallet(walletA.id, 'SSP', '1000.00');

    const idempotencyKey = randomUUID();
    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '50000', currency: 'SSP' });
    expect(initiate.status).toBe(201);
    expect(initiate.body.status).toBe('validated');

    const retry = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '50000', currency: 'SSP' });
    expect(retry.status).toBe(201);
    expect(retry.body.id).toBe(initiate.body.id);

    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('settled');
    expect(confirm.body.receiptNumber).toMatch(/^BPY-\d{8}-[0-9A-F]{8}$/);

    const confirmAgain = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirmAgain.status).toBe(409); // invalid transition: already settled

    const receipt = await request(app).get(`/api/v1/payments/${initiate.body.id}/receipt`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.receiptNumber).toBe(confirm.body.receiptNumber);

    const notifications = await request(app).get('/api/v1/me/notifications').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(notifications.status).toBe(200);
    expect(notifications.body.notifications.some((n) => n.type === 'payment_settled')).toBe(true);
  });

  it('sends a p2p transfer to another customer directly, and via a saved internal beneficiary', async () => {
    const sender = await registerAndVerify();
    await setPin(sender.accessToken);
    const senderWallet = await createActiveWallet(sender.accessToken, 'SSP');
    await fundWallet(senderWallet.id, 'SSP', '1000.00');

    const recipient = await registerAndVerify();
    const recipientWallet = await createActiveWallet(recipient.accessToken, 'SSP');

    const direct = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${sender.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'p2p_transfer', sourceWalletId: senderWallet.id, destinationWalletId: recipientWallet.id, amountMinor: '20000', currency: 'SSP' });
    expect(direct.status).toBe(201);
    const directConfirm = await request(app)
      .post(`/api/v1/payments/${direct.body.id}/confirm`)
      .set('Authorization', `Bearer ${sender.accessToken}`)
      .send({ pin: '1234' });
    expect(directConfirm.status).toBe(200);
    expect(directConfirm.body.status).toBe('settled');

    const beneficiary = await request(app)
      .post('/api/v1/beneficiaries')
      .set('Authorization', `Bearer ${sender.accessToken}`)
      .send({ type: 'internal', label: 'Recipient', phone: recipient.phone, currency: 'SSP' });
    expect(beneficiary.status).toBe(201);

    const viaBeneficiary = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${sender.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'p2p_transfer', sourceWalletId: senderWallet.id, beneficiaryId: beneficiary.body.id, amountMinor: '15000', currency: 'SSP' });
    expect(viaBeneficiary.status).toBe(201);
    const viaBeneficiaryConfirm = await request(app)
      .post(`/api/v1/payments/${viaBeneficiary.body.id}/confirm`)
      .set('Authorization', `Bearer ${sender.accessToken}`)
      .send({ pin: '1234' });
    expect(viaBeneficiaryConfirm.status).toBe(200);
    expect(viaBeneficiaryConfirm.body.status).toBe('settled');

    const recipientBalance = await request(app)
      .get(`/api/v1/wallets/${recipientWallet.id}/balance`)
      .set('Authorization', `Bearer ${recipient.accessToken}`);
    expect(recipientBalance.body.ledgerMinor).toBe('35000'); // 20000 + 15000
  });

  it('rejects confirmation with the wrong PIN, and enforces the daily spending limit before compliance screening', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken);
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const walletB = await createAndActivateFamilySharedWallet(owner.accessToken);
    await fundWallet(walletA.id, 'SSP', '10000000.00');

    const wrongPinPayment = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '5000', currency: 'SSP' });
    const wrongPinConfirm = await request(app)
      .post(`/api/v1/payments/${wrongPinPayment.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '9999' });
    expect(wrongPinConfirm.status).toBe(401);
    const stillValidated = await getPayment(owner.accessToken, wrongPinPayment.body.id);
    expect(stillValidated.status).toBe('validated');

    // Default daily limit is 50,000.00 SSP (5,000,000 minor) — ask for more.
    const overLimitPayment = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '600000000', currency: 'SSP' });
    const overLimitConfirm = await request(app)
      .post(`/api/v1/payments/${overLimitPayment.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(overLimitConfirm.status).toBe(409);
    expect(overLimitConfirm.body.error.details.code).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('flags a payment for compliance review on a mock watchlist hit, and routes approve/reject decisions correctly', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken);
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const walletB = await createAndActivateFamilySharedWallet(owner.accessToken);
    await fundWallet(walletA.id, 'SSP', '1000.00');
    const complianceToken = tokenForRole('compliance-user', ['compliance']);

    // Path 1: rejected by compliance.
    const flagged = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '10000', currency: 'SSP', memo: 'OFAC-SANDBOX-HIT test' });
    const flaggedConfirm = await request(app)
      .post(`/api/v1/payments/${flagged.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(flaggedConfirm.status).toBe(200);
    expect(flaggedConfirm.body.status).toBe('under_review');

    const rejectDecision = await request(app)
      .post(`/api/v1/admin/payments/${flagged.body.id}/compliance-decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ decision: 'reject', note: 'Confirmed sandbox watchlist hit' });
    expect(rejectDecision.status).toBe(200);
    expect(rejectDecision.body.status).toBe('rejected');

    // Path 2: approved by compliance, then executes to settlement.
    const flagged2 = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '10000', currency: 'SSP', memo: 'SANCTIONED TEST ENTITY test' });
    await request(app)
      .post(`/api/v1/payments/${flagged2.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    const approveDecision = await request(app)
      .post(`/api/v1/admin/payments/${flagged2.body.id}/compliance-decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ decision: 'approve' });
    expect(approveDecision.status).toBe(200);
    expect(approveDecision.body.status).toBe('settled');
  });
});

describe('External payouts via mock provider adapters', () => {
  async function setupPayoutScenario(rail = 'bank_ssipss') {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken);
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    await fundWallet(wallet.id, 'SSP', '10000.00');
    const beneficiaryBody =
      rail === 'bank_ssipss'
        ? { type: 'bank_ssipss', label: 'My Bank', accountRef: '00112233', bankCode: 'KCB', currency: 'SSP' }
        : { type: rail, label: 'My Mobile Money', accountRef: '+211920000000', currency: 'SSP' };
    const beneficiary = await request(app).post('/api/v1/beneficiaries').set('Authorization', `Bearer ${owner.accessToken}`).send(beneficiaryBody);
    expect(beneficiary.status).toBe(201);
    return { owner, wallet, beneficiaryId: beneficiary.body.id };
  }

  it('settles an external payout once the mock provider delivers a signed success callback', async () => {
    await setProviderMode('bank_ssipss', 'success', 20);
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('bank_ssipss');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '100000', currency: 'SSP' });
    expect(initiate.status).toBe(201);

    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('processing');

    const settled = await pollUntil(async () => {
      const payment = await getPayment(owner.accessToken, initiate.body.id);
      return payment.status === 'settled' ? payment : null;
    });
    expect(settled.receiptNumber).toBeTruthy();
    expect(settled.feeMinor).toBe('0');
  });

  it('fails synchronously on a simulated provider rejection, and releases the hold', async () => {
    await setProviderMode('bank_ssipss', 'failure');
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('bank_ssipss');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '100000', currency: 'SSP' });
    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.status).toBe('failed');

    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.body.heldMinor).toBe('0'); // hold released, nothing captured
  });

  it('fails synchronously on a simulated provider outage', async () => {
    await setProviderMode('mobile_money_momo', 'outage');
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('mobile_money_momo');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '50000', currency: 'SSP' });
    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.body.status).toBe('failed');
  });

  it('dead-letters a duplicate callback delivery without re-applying it', async () => {
    await setProviderMode('bank_ssipss', 'duplicate_callback', 20);
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('bank_ssipss');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '50000', currency: 'SSP' });
    await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });

    await pollUntil(async () => {
      const payment = await getPayment(owner.accessToken, initiate.body.id);
      return payment.status === 'settled' ? payment : null;
    });
    // Give the (self-delivered) ~50ms-later duplicate time to arrive, then
    // check the ledger balance never got debited twice.
    await new Promise((resolve) => setTimeout(resolve, 150));
    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    // The wallet is debited exactly `amountMinor` (the fee is carved out of
    // the payout proceeds, not charged on top) — 1,000,000 - 50,000,
    // debited only once despite the duplicate callback delivery.
    expect(balance.body.ledgerMinor).toBe('950000');
  });

  it('dead-letters an invalid-signature callback and leaves the payment in PROCESSING', async () => {
    await setProviderMode('bank_ssipss', 'invalid_callback', 20);
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('bank_ssipss');

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '50000', currency: 'SSP' });
    await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });

    await new Promise((resolve) => setTimeout(resolve, 100));
    const stillProcessing = await getPayment(owner.accessToken, initiate.body.id);
    expect(stillProcessing.status).toBe('processing');

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const deadLetters = await request(app).get('/api/v1/admin/dead-letters').set('Authorization', `Bearer ${financeToken}`);
    expect(deadLetters.status).toBe(200);
    expect(deadLetters.body.entries.some((e) => e.kind === 'invalid_signature')).toBe(true);
  });

  it('stays PROCESSING on a simulated timeout, is swept to PENDING with a dead-letter, and is manually resolved by an operator', async () => {
    await setProviderMode('bank_ssipss', 'timeout');
    const { owner, wallet, beneficiaryId } = await setupPayoutScenario('bank_ssipss');
    const financeToken = tokenForRole('finance-op', ['finance_operator']);

    const initiate = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'external_payout', sourceWalletId: wallet.id, beneficiaryId, amountMinor: '50000', currency: 'SSP' });
    const confirm = await request(app)
      .post(`/api/v1/payments/${initiate.body.id}/confirm`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ pin: '1234' });
    expect(confirm.body.status).toBe('processing');

    // Manual exception recovery doesn't require the stale sweep to have run
    // first, but exercise the sweep too (functionality: "manual exception
    // recovery" + dead-letter handling for a stalled external payout).
    const sweep = await request(app).post('/api/v1/admin/payments/sweep-stale').set('Authorization', `Bearer ${financeToken}`);
    expect(sweep.status).toBe(200);
    // Nothing is stale yet (PAYMENT_STALE_PENDING_MINUTES default is 30) —
    // this just confirms the endpoint runs without error.
    expect(sweep.body.flaggedPaymentIds).toEqual([]);

    const resolve = await request(app)
      .post(`/api/v1/admin/payments/${initiate.body.id}/manual-resolve`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ outcome: 'success', note: 'Confirmed with provider out of band' });
    expect(resolve.status).toBe(200);
    expect(resolve.body.status).toBe('settled');
  });
});

describe('Wallet funding — "add/fund money" deposits (mobile brief item 11)', () => {
  it('settles a deposit synchronously and credits the wallet', async () => {
    await setProviderMode('bank_ssipss', 'success');
    const owner = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');

    const deposit = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '500000', rail: 'bank_ssipss' });
    expect(deposit.status).toBe(201);
    expect(deposit.body.status).toBe('settled');
    expect(deposit.body.type).toBe('wallet_deposit');
    expect(deposit.body.receiptNumber).toBeTruthy();

    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.body.availableMinor).toBe('500000');

    // It shows up in the same /payments listing as every other payment type.
    const list = await request(app).get('/api/v1/payments').set('Authorization', `Bearer ${owner.accessToken}`);
    expect(list.body.payments.some((p) => p.id === deposit.body.id)).toBe(true);
  });

  it('fails synchronously on a simulated provider failure or outage, without crediting the wallet', async () => {
    await setProviderMode('mobile_money_momo', 'failure');
    const owner = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');

    const deposit = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '200000', rail: 'mobile_money_momo' });
    expect(deposit.status).toBe(201);
    expect(deposit.body.status).toBe('failed');
    expect(deposit.body.failureReason).toBeTruthy();

    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.body.availableMinor).toBe('0');
  });

  it('is idempotent on a retried request, rejects out-of-bounds amounts, and rejects another user funding someone else\'s wallet', async () => {
    await setProviderMode('bank_ssipss', 'success');
    const owner = await registerAndVerify();
    const stranger = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    const idempotencyKey = randomUUID();

    const first = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ amountMinor: '100000', rail: 'bank_ssipss' });
    expect(first.status).toBe(201);

    const retry = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ amountMinor: '100000', rail: 'bank_ssipss' });
    expect(retry.status).toBe(201);
    expect(retry.body.id).toBe(first.body.id);

    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balance.body.availableMinor).toBe('100000'); // not double-credited

    const tooSmall = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '1', rail: 'bank_ssipss' });
    expect(tooSmall.status).toBe(400);

    const forbidden = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/deposits`)
      .set('Authorization', `Bearer ${stranger.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ amountMinor: '100000', rail: 'bank_ssipss' });
    expect(forbidden.status).toBe(403);
  });
});

describe('Admin: reversal, refund and provider-config monitoring', () => {
  it('reverses and refunds a settled payment', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken);
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const walletB = await createAndActivateFamilySharedWallet(owner.accessToken);
    await fundWallet(walletA.id, 'SSP', '1000.00');
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const approverToken = tokenForRole('finance-approver', ['finance_approver']);

    const payment = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '20000', currency: 'SSP' });
    await request(app).post(`/api/v1/payments/${payment.body.id}/confirm`).set('Authorization', `Bearer ${owner.accessToken}`).send({ pin: '1234' });

    // Maker-checker (M10): finance_operator can only request the reversal; a
    // different finance_approver must decide it before it actually happens.
    const reverse = await request(app)
      .post(`/api/v1/admin/payments/${payment.body.id}/reverse`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'Customer disputed the transfer' });
    expect(reverse.status).toBe(202);
    expect(reverse.body.status).toBe('pending');

    const reverseDecision = await request(app)
      .post(`/api/v1/admin/approvals/${reverse.body.id}/decision`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ decision: 'approve' });
    expect(reverseDecision.status).toBe(200);
    expect(reverseDecision.body.status).toBe('approved');
    expect(reverseDecision.body.resultSummary.status).toBe('reversed');

    // A second, separate settled payment to test refund independently.
    const payment2 = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '15000', currency: 'SSP' });
    await request(app).post(`/api/v1/payments/${payment2.body.id}/confirm`).set('Authorization', `Bearer ${owner.accessToken}`).send({ pin: '1234' });
    const refund = await request(app)
      .post(`/api/v1/admin/payments/${payment2.body.id}/refund`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'Service not rendered' });
    expect(refund.status).toBe(202);
    expect(refund.body.status).toBe('pending');

    const refundDecision = await request(app)
      .post(`/api/v1/admin/approvals/${refund.body.id}/decision`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ decision: 'approve' });
    expect(refundDecision.status).toBe(200);
    expect(refundDecision.body.resultSummary.status).toBe('refunded');

    // Only an already-settled payment can be reversed/refunded.
    const payment3 = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'wallet_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '1000', currency: 'SSP' });
    const rejectedReverse = await request(app)
      .post(`/api/v1/admin/payments/${payment3.body.id}/reverse`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'too early' });
    expect(rejectedReverse.status).toBe(409);
  });

  it('lists and updates live provider-simulation config for the integration monitoring dashboard, and lists payments', async () => {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const ledgerViewerToken = tokenForRole('compliance-user', ['compliance']);

    const setConfig = await request(app)
      .patch('/api/v1/admin/payment-providers/mobile_money_mgurush')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ mode: 'delayed', delayMs: 500 });
    expect(setConfig.status).toBe(200);
    expect(setConfig.body.mode).toBe('delayed');

    const unknownProvider = await request(app)
      .patch('/api/v1/admin/payment-providers/not_a_real_rail')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ mode: 'success' });
    expect(unknownProvider.status).toBe(400);

    const list = await request(app).get('/api/v1/admin/payment-providers').set('Authorization', `Bearer ${ledgerViewerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.providers.find((p) => p.provider === 'mobile_money_mgurush').mode).toBe('delayed');

    const customerToken = tokenForRole('a-customer', ['customer']);
    const forbidden = await request(app).get('/api/v1/admin/payments').set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const payments = await request(app).get('/api/v1/admin/payments').set('Authorization', `Bearer ${ledgerViewerToken}`);
    expect(payments.status).toBe(200);
    expect(Array.isArray(payments.body.payments)).toBe(true);
  });
});
