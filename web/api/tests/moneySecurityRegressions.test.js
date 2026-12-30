// Regression tests for money-movement and account-security bugs: each one
// fails against the code as it was before the corresponding fix. Runs against
// the real Postgres ledger and the in-memory Mongoose fakes, like
// payments.test.js.
import './helpers/testEnv.js';
import { randomUUID } from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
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
const fxRateStore = createFakeCollection();
const fxQuoteStore = createFakeCollection();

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

vi.mock('../src/models/fxRate.model.js', () => ({
  FxRate: { findOne: (filter) => fxRateStore.findOne(filter), create: (data) => fxRateStore.create(data) },
}));
vi.mock('../src/models/fxQuote.model.js', () => ({
  FxQuote: { findOne: (filter) => fxQuoteStore.findOne(filter), create: (data) => fxQuoteStore.create(data) },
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
  await fxRateStore.deleteMany();
  await fxQuoteStore.deleteMany();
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

function api(method, path, token) {
  const req = request(app)[method](`/api/v1${path}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

const maker = () => tokenForRole('maker', ['finance_operator']);

/** Files an admin request as one staff member and approves it as another (maker-checker). */
async function fileAndApprove(path, body = { reason: 'test' }) {
  const filed = await api('post', path, maker()).send(body);
  expect(filed.status).toBe(202);
  return api('post', `/admin/approvals/${filed.body.id}/decision`, tokenForRole('checker', ['finance_approver'])).send({ decision: 'approve' });
}

async function ledgerBalance(token, walletId) {
  return (await api('get', `/wallets/${walletId}/balance`, token)).body.ledgerMinor;
}

/** Two unrelated customers, each with a PIN and an active SSP wallet; `a` optionally funded. */
async function twoCustomers(fundA) {
  const a = await registerAndVerify();
  const b = await registerAndVerify();
  await setPin(a.accessToken, '1234');
  await setPin(b.accessToken, '5678');
  const walletA = await createActiveWallet(a.accessToken);
  const walletB = await createActiveWallet(b.accessToken);
  if (fundA) await fundWallet(walletA.id, 'SSP', fundA);
  return { a, b, walletA, walletB };
}

function initiate(token, body, key = randomUUID()) {
  return api('post', '/payments', token).set('Idempotency-Key', key).send({ currency: 'SSP', ...body });
}

async function settledP2p(a, walletA, walletB, amountMinor) {
  const payment = await initiate(a.accessToken, { type: 'p2p_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor });
  const confirmed = await api('post', `/payments/${payment.body.id}/confirm`, a.accessToken).send({ pin: '1234' });
  expect(confirmed.body.status).toBe('settled');
  return confirmed.body;
}

function transfer(token, fromWalletId, body) {
  return api('post', `/wallets/${fromWalletId}/transfers`, token).set('Idempotency-Key', randomUUID()).send(body);
}

async function payoutBeneficiary(token) {
  const res = await api('post', '/beneficiaries', token).send({ type: 'bank_ssipss', label: 'My Bank', accountRef: '00112233', bankCode: 'KCB', currency: 'SSP' });
  expect(res.status).toBe(201);
  return res.body.id;
}

async function settledPayout(a, walletA, amountMinor) {
  await setProviderMode('bank_ssipss', 'success');
  const beneficiaryId = await payoutBeneficiary(a.accessToken);
  const payment = await initiate(a.accessToken, { type: 'external_payout', sourceWalletId: walletA.id, beneficiaryId, amountMinor });
  await api('post', `/payments/${payment.body.id}/confirm`, a.accessToken).send({ pin: '1234' });
  return pollUntil(async () => {
    const current = await getPayment(a.accessToken, payment.body.id);
    return current.status === 'settled' ? current : null;
  });
}

describe('A payment can only be reversed once', () => {
  it('refuses a ledger reversal after a payment reversal', async () => {
    const { a, b, walletA, walletB } = await twoCustomers('1000.00');
    const payment = await settledP2p(a, walletA, walletB, '50000');

    expect((await fileAndApprove(`/admin/payments/${payment.id}/reverse`)).status).toBe(200);
    const second = await fileAndApprove(`/admin/ledger/transactions/${payment.ledgerTransactionId}/reverse`);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_COMPENSATED');

    expect(await ledgerBalance(a.accessToken, walletA.id)).toBe('100000');
    expect(await ledgerBalance(b.accessToken, walletB.id)).toBe('0');
  });

  it('marks the payment reversed when its ledger transaction is reversed, so it cannot then be refunded', async () => {
    const { a, walletA, walletB } = await twoCustomers('1000.00');
    const payment = await settledP2p(a, walletA, walletB, '50000');

    expect((await fileAndApprove(`/admin/ledger/transactions/${payment.ledgerTransactionId}/reverse`)).status).toBe(200);
    expect((await getPayment(a.accessToken, payment.id)).status).toBe('reversed');
    expect((await api('post', `/admin/payments/${payment.id}/refund`, maker()).send({ reason: 'again' })).status).toBe(409);
    expect(await ledgerBalance(a.accessToken, walletA.id)).toBe('100000');
  });
});

describe("A bank or mobile-money provider's own charge", () => {
  // Set by staff per provider, paid by the customer on top of the amount sent.
  const setCharge = async (SSP) => {
    const res = await api('patch', '/admin/payment-providers/bank_ssipss', maker()).send({ mode: 'success', delayMs: 10, chargeMinor: { SSP } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.chargeMinor).toEqual({ SSP, USD: '0' });
  };
  beforeEach(() => setCharge('10000'));
  afterEach(() => setCharge('0'));

  it('is shown before the PIN, added to the amount, and owed to the provider', async () => {
    const { a, walletA } = await twoCustomers('1100.00'); // exactly the payout plus the charge
    const { getPaymentProvider } = await import('../src/services/paymentProviders/index.js');
    const payoutSpy = vi.spyOn(getPaymentProvider('bank_ssipss'), 'initiatePayout');

    const beneficiaryId = await payoutBeneficiary(a.accessToken);
    const quoted = await initiate(a.accessToken, { type: 'external_payout', sourceWalletId: walletA.id, beneficiaryId, amountMinor: '100000' });
    expect(quoted.body).toMatchObject({ feeMinor: '0', providerChargeMinor: '10000', totalMinor: '110000' });

    const payout = await settledPayout(a, walletA, '100000');
    expect(payoutSpy.mock.calls[0][0].amountMinor).toBe('100000');
    payoutSpy.mockRestore();

    const { getTransactionWithEntries } = await import('@beelapay/financial-core');
    const { journalEntries } = await getTransactionWithEntries(payout.ledgerTransactionId);
    expect(journalEntries.map((e) => `${e.direction} ${e.amount_minor_units}`).sort()).toEqual(['credit 10000', 'credit 100000', 'debit 110000']);
    expect(await ledgerBalance(a.accessToken, walletA.id)).toBe('0');
  });

  it('is refused when the wallet cannot cover it', async () => {
    const { a, walletA } = await twoCustomers('1000.00');
    const beneficiaryId = await payoutBeneficiary(a.accessToken);
    const res = await initiate(a.accessToken, { type: 'external_payout', sourceWalletId: walletA.id, beneficiaryId, amountMinor: '100000' });
    const confirm = await api('post', `/payments/${res.body.id}/confirm`, a.accessToken).send({ pin: '1234' });
    expect(confirm.body.error.code).toBe('INSUFFICIENT_FUNDS');
  });

  it('is not part of a refund, but is returned by a reversal', async () => {
    const { a, walletA } = await twoCustomers('2200.00');
    const refunded = await settledPayout(a, walletA, '100000');
    expect((await fileAndApprove(`/admin/payments/${refunded.id}/refund`)).status).toBe(200);
    expect(await ledgerBalance(a.accessToken, walletA.id)).toBe('210000');

    const reversed = await settledPayout(a, walletA, '100000');
    expect((await fileAndApprove(`/admin/payments/${reversed.id}/reverse`)).status).toBe(200);
    expect(await ledgerBalance(a.accessToken, walletA.id)).toBe('210000');
  });

  it('cannot be set to an absurd or malformed amount', async () => {
    for (const SSP of ['-1', '1.5', '01', '9999999999', 100]) {
      const res = await api('patch', '/admin/payment-providers/bank_ssipss', maker()).send({ mode: 'success', chargeMinor: { SSP } });
      expect(res.status, String(SSP)).toBe(400);
    }
  });
});

describe('A payment the ledger refuses', () => {
  it('ends up failed, not stuck in processing, when funds are insufficient', async () => {
    const { a, walletA, walletB } = await twoCustomers();
    const internal = await initiate(a.accessToken, { type: 'p2p_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '1000' });
    const beneficiaryId = await payoutBeneficiary(a.accessToken);
    const external = await initiate(a.accessToken, { type: 'external_payout', sourceWalletId: walletA.id, beneficiaryId, amountMinor: '50000' });

    for (const payment of [internal.body, external.body]) {
      const confirm = await api('post', `/payments/${payment.id}/confirm`, a.accessToken).send({ pin: '1234' });
      expect(confirm.status).toBe(400);
      expect(confirm.body.error.code).toBe('INSUFFICIENT_FUNDS');
      const after = await getPayment(a.accessToken, payment.id);
      expect(after.status).toBe('failed');
      expect(after.failureReason).toBe('Insufficient available funds');
    }
  });
});

describe('Frozen wallets', () => {
  it('blocks FX conversion, and a customer cannot lift an admin freeze by unfreezing or re-activating', async () => {
    const { a, walletA } = await twoCustomers('10000.00');
    const usd = await createActiveWallet(a.accessToken, 'USD');
    expect((await fileAndApprove(`/admin/wallets/${walletA.id}/freeze`)).status).toBe(200);

    const quote = await api('post', '/fx/quotes', a.accessToken).send({ sourceCurrency: 'SSP', targetCurrency: 'USD', sourceAmountMinor: '500000' });
    const convert = await api('post', `/fx/quotes/${quote.body.id}/convert`, a.accessToken)
      .set('Idempotency-Key', randomUUID())
      .send({ sourceWalletId: walletA.id, targetWalletId: usd.id });
    expect(convert.status).toBe(409);

    expect((await api('post', `/wallets/${walletA.id}/unfreeze`, a.accessToken)).status).toBe(403);
    expect((await api('post', `/wallets/${walletA.id}/activate`, a.accessToken)).status).toBe(409);
    expect((await api('get', `/wallets/${walletA.id}`, a.accessToken)).body.status).toBe('frozen');

    expect((await fileAndApprove(`/admin/wallets/${walletA.id}/unfreeze`)).status).toBe(200);
    expect((await api('get', `/wallets/${walletA.id}`, a.accessToken)).body.status).toBe('active');
  });

  it("lets an admin freeze take over a customer's own freeze", async () => {
    const { a, walletA } = await twoCustomers();
    expect((await api('post', `/wallets/${walletA.id}/freeze`, a.accessToken).send({ reason: 'lost phone' })).status).toBe(200);
    expect((await fileAndApprove(`/admin/wallets/${walletA.id}/freeze`)).status).toBe(200);
    expect((await api('post', `/wallets/${walletA.id}/unfreeze`, a.accessToken)).status).toBe(403);
  });

  it('does not let a compliance approval release a payment from a wallet frozen during review', async () => {
    const { a, b, walletA, walletB } = await twoCustomers('1000.00');
    const payment = await initiate(a.accessToken, {
      type: 'p2p_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '1000', memo: 'SANCTIONED TEST ENTITY',
    });
    const confirm = await api('post', `/payments/${payment.body.id}/confirm`, a.accessToken).send({ pin: '1234' });
    expect(confirm.body.status).toBe('under_review');
    await fileAndApprove(`/admin/wallets/${walletA.id}/freeze`);

    const compliance = tokenForRole('compliance-officer', ['compliance']);
    const decision = await api('post', `/admin/payments/${payment.body.id}/compliance-decision`, compliance).send({ decision: 'approve' });
    expect(decision.status).toBe(409);
    expect(await ledgerBalance(b.accessToken, walletB.id)).toBe('0');
  });

  it('only lets the family master freeze or unfreeze the shared wallet', async () => {
    const master = await registerAndVerify();
    const member = await registerAndVerify();
    const shared = await createAndActivateFamilySharedWallet(master.accessToken);
    const family = await familyStore.findOne({});
    const invite = await api('post', `/family/${family.id}/invitations`, master.accessToken).send({ phone: member.phone });
    expect((await api('post', '/family/invitations/accept', member.accessToken).send({ token: invite.body.devToken })).status).toBe(200);
    expect((await api('get', `/wallets/${shared.id}`, member.accessToken)).status).toBe(200); // can view...

    expect((await api('post', `/wallets/${shared.id}/freeze`, member.accessToken).send({ reason: 'hi' })).status).toBe(403); // ...but not freeze
    expect((await api('post', `/wallets/${shared.id}/freeze`, master.accessToken).send({ reason: 'hi' })).status).toBe(200);
    expect((await api('post', `/wallets/${shared.id}/unfreeze`, member.accessToken)).status).toBe(403);
    expect((await api('post', `/wallets/${shared.id}/unfreeze`, master.accessToken)).status).toBe(200);
  });
});

describe('Direct wallet transfers', () => {
  it('require the correct transaction PIN', async () => {
    const { a, b, walletA, walletB } = await twoCustomers('1000.00');
    const body = { destinationWalletId: walletB.id, amountMinor: '1000' };
    expect((await transfer(a.accessToken, walletA.id, body)).status).toBe(400);
    const wrong = await transfer(a.accessToken, walletA.id, { ...body, pin: '0000' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INCORRECT_PIN');
    expect(await ledgerBalance(b.accessToken, walletB.id)).toBe('0');
    expect((await transfer(a.accessToken, walletA.id, { ...body, pin: '1234' })).status).toBe(201);
  });

  it('refuse a transfer that compliance screening flags', async () => {
    const { a, b, walletA, walletB } = await twoCustomers('1000.00');
    const res = await transfer(a.accessToken, walletA.id, { destinationWalletId: walletB.id, amountMinor: '1000', pin: '1234', memo: 'SANCTIONED TEST ENTITY' });
    expect(res.status).toBe(409);
    expect(res.body.error.details.code).toBe('COMPLIANCE_REVIEW_REQUIRED');
    expect(await ledgerBalance(b.accessToken, walletB.id)).toBe('0');
  });
});

describe('Suspended accounts', () => {
  it('lose access immediately and cannot refresh, even after being reactivated', async () => {
    const { a, walletA } = await twoCustomers();
    const setStatus = (status) => api('post', `/admin/users/${a.userId}/status`, tokenForRole('admin-user', ['admin'])).send({ status, reason: 'test' });
    expect((await setStatus('suspended')).status).toBe(200);

    expect((await api('get', `/wallets/${walletA.id}/balance`, a.accessToken)).status).toBe(401);
    expect((await api('post', '/auth/refresh').send({ refreshToken: a.refreshToken })).status).toBe(401);

    expect((await setStatus('active')).status).toBe(200);
    expect((await api('post', '/auth/refresh').send({ refreshToken: a.refreshToken })).status).toBe(401); // must log in again
  });

  it('cannot refresh even if a refresh token was left unrevoked', async () => {
    const { a } = await twoCustomers();
    userStore._store.get(a.userId).status = 'suspended';
    const res = await api('post', '/auth/refresh').send({ refreshToken: a.refreshToken });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('ACCOUNT_NOT_ACTIVE');
  });
});

describe('Changing a transaction PIN', () => {
  it('needs the current PIN', async () => {
    const { a } = await twoCustomers();
    const change = (body) => api('post', '/auth/pin', a.accessToken).send({ pin: '9999', ...body });
    expect((await change({})).body.error.code).toBe('CURRENT_PIN_REQUIRED');
    expect((await change({ currentPin: '0000' })).status).toBe(401);
    expect((await change({ currentPin: '1234' })).status).toBe(204);
    expect((await api('post', '/auth/pin/verify', a.accessToken).send({ pin: '9999' })).status).toBe(200);
  });

  it('accepts a reset code sent to the phone when the PIN is forgotten', async () => {
    const { a } = await twoCustomers();
    const otp = await api('post', '/auth/otp/request').send({ phone: a.phone, purpose: 'pin_reset' });
    const wrongCode = otp.body.devCode === '000000' ? '111111' : '000000';
    expect((await api('post', '/auth/pin', a.accessToken).send({ pin: '9999', resetCode: wrongCode })).status).toBe(400);
    expect((await api('post', '/auth/pin', a.accessToken).send({ pin: '9999', resetCode: otp.body.devCode })).status).toBe(204);
    expect((await api('post', '/auth/pin/verify', a.accessToken).send({ pin: '9999' })).status).toBe(200);
  });
});

describe('Idempotency keys', () => {
  it("never return another customer's payment or deposit", async () => {
    const { a, b, walletA, walletB } = await twoCustomers();
    const key = randomUUID();
    const first = await initiate(a.accessToken, { type: 'p2p_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '1000' }, key);
    const retry = await initiate(a.accessToken, { type: 'p2p_transfer', sourceWalletId: walletA.id, destinationWalletId: walletB.id, amountMinor: '1000' }, key);
    expect(retry.body.id).toBe(first.body.id);
    const other = await initiate(b.accessToken, { type: 'p2p_transfer', sourceWalletId: walletB.id, destinationWalletId: walletA.id, amountMinor: '777' }, key);
    expect(other.status).toBe(201);
    expect(other.body.id).not.toBe(first.body.id);
    expect(other.body.amountMinor).toBe('777');

    const depositKey = randomUUID();
    const deposit = (token, walletId) =>
      api('post', `/wallets/${walletId}/deposits`, token).set('Idempotency-Key', depositKey).send({ amountMinor: '5000', rail: 'mobile_money_momo' });
    const depositA = await deposit(a.accessToken, walletA.id);
    const depositB = await deposit(b.accessToken, walletB.id);
    expect(depositA.status).toBe(201);
    expect(depositB.status).toBe(201);
    expect(depositB.body.id).not.toBe(depositA.body.id);
  });
});
