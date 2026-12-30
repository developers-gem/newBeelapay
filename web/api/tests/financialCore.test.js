// These tests exercise the real double-entry Ledger Posting Service
// (packages/financial-core) end-to-end, including its DB triggers —
// testEnv.js points LEDGER_DATABASE_URL at the real dev Postgres instance
// financial-core's own test suite also uses.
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
const identityDocumentStore = createFakeCollection();
const kycCaseStore = createFakeCollection();
const walletStore = createFakeCollection();
const familyStore = createFakeCollection();
const familyMemberStore = createFakeCollection();
const familyInvitationStore = createFakeCollection();
const fxRateStore = createFakeCollection();
const fxQuoteStore = createFakeCollection();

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
vi.mock('../src/models/fxRate.model.js', () => ({
  FxRate: {
    findOne: (filter) => fxRateStore.findOne(filter),
    create: (data) => fxRateStore.create(data),
  },
}));
vi.mock('../src/models/fxQuote.model.js', () => ({
  FxQuote: {
    findOne: (filter) => fxQuoteStore.findOne(filter),
    create: (data) => fxQuoteStore.create(data),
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
  await identityDocumentStore.deleteMany();
  await kycCaseStore.deleteMany();
  await walletStore.deleteMany();
  await familyStore.deleteMany();
  await familyMemberStore.deleteMany();
  await familyInvitationStore.deleteMany();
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
  const phone = `+21190000${String(1000 + phoneCounter).slice(-4)}`;
  const payload = { phone, legalName: 'Finance Test User', residenceCountry: 'SS', password: 'a-very-strong-password' };
  const registerRes = await request(app).post('/api/v1/auth/register').send(payload);
  const verifyRes = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ phone, code: registerRes.body.devCode, purpose: 'registration' });
  await request(app).post('/api/v1/auth/pin').set('Authorization', `Bearer ${verifyRes.body.accessToken}`).send({ pin: '1234' });
  return { ...verifyRes.body, phone, userId: verifyRes.body.profile?.id };
}

async function createActiveWallet(accessToken, currency = 'SSP') {
  const createRes = await request(app)
    .post('/api/v1/wallets')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ currency });
  expect(createRes.status).toBe(201);
  const activateRes = await request(app)
    .post(`/api/v1/wallets/${createRes.body.id}/activate`)
    .set('Authorization', `Bearer ${accessToken}`);
  expect(activateRes.status).toBe(200);
  return activateRes.body;
}

/** Funds a wallet directly through the ledger posting service (there is no customer-facing deposit/top-up endpoint in this MVP phase — see documentation). Mirrors packages/financial-core/tests' own funding helper. */
async function fundWallet(walletId, currency, amountDecimal) {
  const { postJournal, getOrCreateAccount } = await import('@beelapay/financial-core');
  const { walletAccountCode, suspenseBankFundingAccountCode } = await import(
    '@beelapay/financial-core/src/chartOfAccounts.js'
  );
  const { toMinorUnits } = await import('@beelapay/financial-core/src/money.js');
  await getOrCreateAccount({ code: walletAccountCode(walletId, currency), type: 'liability', currency, ownerType: 'customer', ownerId: walletId });
  await postJournal({
    type: 'payment',
    idempotencyKey: `test-fund-${randomUUID()}`,
    correlationId: `test-fund-${randomUUID()}`,
    legs: [
      {
        accountCode: suspenseBankFundingAccountCode(currency),
        currency,
        ownerType: 'internal',
        direction: 'debit',
        amountMinorUnits: toMinorUnits(amountDecimal, currency),
      },
      {
        accountCode: walletAccountCode(walletId, currency),
        currency,
        ownerType: 'customer',
        ownerId: walletId,
        direction: 'credit',
        amountMinorUnits: toMinorUnits(amountDecimal, currency),
        walletId,
      },
    ],
  });
}

describe('Wallet management (Module M04)', () => {
  it('creates, activates and views a wallet, and rejects a duplicate same-currency wallet', async () => {
    const { accessToken } = await registerAndVerify();
    const wallet = await createActiveWallet(accessToken, 'SSP');
    expect(wallet.status).toBe('active');
    expect(wallet.currency).toBe('SSP');

    const dup = await request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${accessToken}`).send({ currency: 'SSP' });
    expect(dup.status).toBe(409);
  });

  it('rejects creating a wallet in a currency not active for the South Sudan MVP configuration', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${accessToken}`).send({ currency: 'AED' });
    expect(res.status).toBe(400);
  });

  it('reads balance (available/ledger/held/pending) after funding', async () => {
    const { accessToken } = await registerAndVerify();
    const wallet = await createActiveWallet(accessToken, 'SSP');
    await fundWallet(wallet.id, 'SSP', '1000.00');

    const balance = await request(app).get(`/api/v1/wallets/${wallet.id}/balance`).set('Authorization', `Bearer ${accessToken}`);
    expect(balance.status).toBe(200);
    expect(balance.body.ledgerMinor).toBe('100000');
    expect(balance.body.availableMinor).toBe('100000');
  });

  it('freezes and unfreezes a wallet, and blocks transfers out of a frozen wallet', async () => {
    const { accessToken } = await registerAndVerify();
    const walletA = await createActiveWallet(accessToken, 'SSP');
    const other = await registerAndVerify();
    const walletB = await createActiveWallet(other.accessToken, 'SSP');
    await fundWallet(walletA.id, 'SSP', '500.00');

    const freeze = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/freeze`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ reason: 'suspicious activity test' });
    expect(freeze.status).toBe(200);
    expect(freeze.body.status).toBe('frozen');

    const blockedTransfer = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: walletB.id, amountMinor: '1000', pin: '1234' });
    expect(blockedTransfer.status).toBe(409);

    const unfreeze = await request(app).post(`/api/v1/wallets/${walletA.id}/unfreeze`).set('Authorization', `Bearer ${accessToken}`);
    expect(unfreeze.status).toBe(200);
    expect(unfreeze.body.status).toBe('active');
  });

  it('transfers between two wallets, is idempotent on retry, and rejects insufficient funds', async () => {
    const owner = await registerAndVerify();
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const recipient = await registerAndVerify();
    const walletB = await createActiveWallet(recipient.accessToken, 'SSP');
    await fundWallet(walletA.id, 'SSP', '300.00');

    const idempotencyKey = randomUUID();
    const first = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ destinationWalletId: walletB.id, amountMinor: '10000', pin: '1234' });
    expect(first.status).toBe(201);

    const retry = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ destinationWalletId: walletB.id, amountMinor: '10000', pin: '1234' });
    expect(retry.status).toBe(201);
    expect(retry.body.transactionId).toBe(first.body.transactionId);

    const balanceA = await request(app).get(`/api/v1/wallets/${walletA.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balanceA.body.ledgerMinor).toBe('20000'); // 300 - 100, debited only once despite the retry

    // 1,000.00 SSP: within the default daily/monthly limits but more than
    // the 200.00 SSP actually remaining in the wallet after the transfer above.
    const insufficient = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: walletB.id, amountMinor: '100000', pin: '1234' });
    expect(insufficient.status).toBe(400);
    expect(insufficient.body.error.code).toBe('INSUFFICIENT_FUNDS');
  });

  it('enforces the configured daily spending limit', async () => {
    const owner = await registerAndVerify();
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const recipient = await registerAndVerify();
    const walletB = await createActiveWallet(recipient.accessToken, 'SSP');
    await fundWallet(walletA.id, 'SSP', '10000000.00'); // far more than enough funds

    // Default daily limit is 50,000.00 SSP (5,000,000 minor units) — ask for more than that in one go.
    const overLimit = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: walletB.id, amountMinor: '600000000', pin: '1234' });
    expect(overLimit.status).toBe(409);
    expect(overLimit.body.error.details.code).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('shows transaction history for a wallet', async () => {
    const owner = await registerAndVerify();
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const recipient = await registerAndVerify();
    const walletB = await createActiveWallet(recipient.accessToken, 'SSP');
    await fundWallet(walletA.id, 'SSP', '50.00');

    await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: walletB.id, amountMinor: '500', pin: '1234' });

    const history = await request(app).get(`/api/v1/wallets/${walletA.id}/transactions`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(history.status).toBe(200);
    expect(history.body.entries.length).toBeGreaterThanOrEqual(2); // funding credit + transfer debit
  });
});

describe('Family & relationship management (Module M03)', () => {
  it('lets a master create a family, invite an attached account, and accept the invitation', async () => {
    const master = await registerAndVerify();
    const createFamily = await request(app).post('/api/v1/family').set('Authorization', `Bearer ${master.accessToken}`).send({ name: 'The Testers' });
    expect(createFamily.status).toBe(201);
    const familyId = createFamily.body.id;

    const attached = await registerAndVerify();
    const invite = await request(app)
      .post(`/api/v1/family/${familyId}/invitations`)
      .set('Authorization', `Bearer ${master.accessToken}`)
      .send({ phone: attached.phone });
    expect(invite.status).toBe(201);

    const accept = await request(app)
      .post('/api/v1/family/invitations/accept')
      .set('Authorization', `Bearer ${attached.accessToken}`)
      .send({ token: invite.body.devToken });
    expect(accept.status).toBe(200);
    expect(accept.body.membership.role).toBe('attached');

    const members = await request(app).get(`/api/v1/family/${familyId}/members`).set('Authorization', `Bearer ${master.accessToken}`);
    expect(members.status).toBe(200);
    expect(members.body.members).toHaveLength(2);
    expect(members.body.members.every((m) => m.name === 'Finance Test User')).toBe(true);
  });

  it("the master can manage the shared wallet but never automatically gains access to the attached member's private wallet", async () => {
    const master = await registerAndVerify();
    const createFamily = await request(app).post('/api/v1/family').set('Authorization', `Bearer ${master.accessToken}`).send({});
    const familyId = createFamily.body.id;
    const sharedWalletId = createFamily.body.sharedWalletId;

    const attached = await registerAndVerify();
    const invite = await request(app)
      .post(`/api/v1/family/${familyId}/invitations`)
      .set('Authorization', `Bearer ${master.accessToken}`)
      .send({ phone: attached.phone });
    const accepted = await request(app)
      .post('/api/v1/family/invitations/accept')
      .set('Authorization', `Bearer ${attached.accessToken}`)
      .send({ token: invite.body.devToken });

    // Master activates and can view the SHARED wallet.
    await request(app).post(`/api/v1/wallets/${sharedWalletId}/activate`).set('Authorization', `Bearer ${master.accessToken}`);
    const masterViewsShared = await request(app).get(`/api/v1/wallets/${sharedWalletId}`).set('Authorization', `Bearer ${master.accessToken}`);
    expect(masterViewsShared.status).toBe(200);

    // The attached member's own PRIVATE wallet was created on acceptance — find it.
    const myWallets = await request(app).get('/api/v1/wallets').set('Authorization', `Bearer ${attached.accessToken}`);
    const privateWallet = myWallets.body.wallets.find((w) => w.visibility === 'private');
    expect(privateWallet).toBeTruthy();
    expect(accepted.status).toBe(200);

    // The master has NO route to the attached member's private wallet.
    const masterViewsPrivate = await request(app)
      .get(`/api/v1/wallets/${privateWallet.id}`)
      .set('Authorization', `Bearer ${master.accessToken}`);
    expect(masterViewsPrivate.status).toBe(403);
    const masterViewsPrivateHistory = await request(app)
      .get(`/api/v1/wallets/${privateWallet.id}/transactions`)
      .set('Authorization', `Bearer ${master.accessToken}`);
    expect(masterViewsPrivateHistory.status).toBe(403);
  });

  // Production-readiness audit (QA/security pass) — regression test for a
  // broken-object-level-authorization (IDOR) finding: freezeWallet/
  // unfreezeWallet had no ownership check at all (unlike activateWallet,
  // getWallet, getBalances, getHistory, which all do), so any authenticated
  // customer who learned another customer's wallet id could freeze
  // (denial-of-service) or unfreeze it. Fixed in wallet.service.js by
  // mirroring activateWallet's assertCanViewWallet check, with an explicit
  // skipOwnershipCheck escape hatch for the already-RBAC-gated admin
  // maker-checker path (see wallet.service.js and ledgerAdmin.service.js).
  it('rejects a stranger (no family relationship, not the owner) freezing or unfreezing someone else\'s personal wallet (IDOR regression)', async () => {
    const owner = await registerAndVerify();
    const stranger = await registerAndVerify();

    const createWallet = await request(app)
      .post('/api/v1/wallets')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ currency: 'SSP' });
    const wallet = createWallet.body;
    expect(wallet.id).toBeTruthy();
    await request(app).post(`/api/v1/wallets/${wallet.id}/activate`).set('Authorization', `Bearer ${owner.accessToken}`);

    const strangerFreeze = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/freeze`)
      .set('Authorization', `Bearer ${stranger.accessToken}`)
      .send({ reason: 'attempted takeover' });
    expect(strangerFreeze.status).toBe(403);

    // Confirm the wallet was NOT actually frozen by the rejected attempt —
    // the owner can still use it normally.
    const stillActive = await request(app).get(`/api/v1/wallets/${wallet.id}`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(stillActive.body.status).toBe('active');

    // Now the owner legitimately freezes their own wallet...
    const ownerFreeze = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/freeze`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ reason: 'lost phone' });
    expect(ownerFreeze.status).toBe(200);

    // ...and a stranger cannot unfreeze it either.
    const strangerUnfreeze = await request(app)
      .post(`/api/v1/wallets/${wallet.id}/unfreeze`)
      .set('Authorization', `Bearer ${stranger.accessToken}`);
    expect(strangerUnfreeze.status).toBe(403);

    const stillFrozen = await request(app).get(`/api/v1/wallets/${wallet.id}`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(stillFrozen.body.status).toBe('frozen');
  });

  it('enforces granted shared-wallet permissions: an attached member without initiate_transaction cannot spend from the shared wallet', async () => {
    const master = await registerAndVerify();
    const createFamily = await request(app).post('/api/v1/family').set('Authorization', `Bearer ${master.accessToken}`).send({});
    const familyId = createFamily.body.id;
    const sharedWalletId = createFamily.body.sharedWalletId;
    await request(app).post(`/api/v1/wallets/${sharedWalletId}/activate`).set('Authorization', `Bearer ${master.accessToken}`);
    await fundWallet(sharedWalletId, 'SSP', '200.00');

    const attached = await registerAndVerify();
    const invite = await request(app)
      .post(`/api/v1/family/${familyId}/invitations`)
      .set('Authorization', `Bearer ${master.accessToken}`)
      .send({ phone: attached.phone });
    await request(app).post('/api/v1/family/invitations/accept').set('Authorization', `Bearer ${attached.accessToken}`).send({ token: invite.body.devToken });

    const outsider = await registerAndVerify();
    const outsiderWallet = await createActiveWallet(outsider.accessToken, 'SSP');

    // Default-accepted attached member only has 'view' — cannot initiate a transfer from the shared wallet.
    const forbidden = await request(app)
      .post(`/api/v1/wallets/${sharedWalletId}/transfers`)
      .set('Authorization', `Bearer ${attached.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: outsiderWallet.id, amountMinor: '100', pin: '1234' });
    expect(forbidden.status).toBe(403);

    // Master grants initiate_transaction permission.
    const grant = await request(app)
      .patch(`/api/v1/family/${familyId}/members/${attached.userId}`)
      .set('Authorization', `Bearer ${master.accessToken}`)
      .send({ sharedWalletPermissions: ['view', 'initiate_transaction'] });
    expect(grant.status).toBe(200);

    const allowed = await request(app)
      .post(`/api/v1/wallets/${sharedWalletId}/transfers`)
      .set('Authorization', `Bearer ${attached.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: outsiderWallet.id, amountMinor: '100', pin: '1234' });
    expect(allowed.status).toBe(201);

    // Master revokes it via an account restriction (status: 'suspended' on the membership).
    await request(app)
      .patch(`/api/v1/family/${familyId}/members/${attached.userId}`)
      .set('Authorization', `Bearer ${master.accessToken}`)
      .send({ status: 'suspended' });

    const blockedAfterSuspension = await request(app)
      .post(`/api/v1/wallets/${sharedWalletId}/transfers`)
      .set('Authorization', `Bearer ${attached.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: outsiderWallet.id, amountMinor: '100', pin: '1234' });
    expect(blockedAfterSuspension.status).toBe(403);
  });
});

describe('FX & currency engine (Module M06)', () => {
  it('creates a quote, locks it, and converts it between two of the same user\u2019s wallets at the guaranteed recipient amount', async () => {
    const user = await registerAndVerify();
    const sspWallet = await createActiveWallet(user.accessToken, 'SSP');
    const usdWallet = await createActiveWallet(user.accessToken, 'USD');
    await fundWallet(sspWallet.id, 'SSP', '200000.00');

    const quoteRes = await request(app)
      .post('/api/v1/fx/quotes')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ sourceCurrency: 'SSP', targetCurrency: 'USD', sourceAmountMinor: '13000000' }); // 130,000.00 SSP
    expect(quoteRes.status).toBe(201);
    expect(BigInt(quoteRes.body.targetAmountMinor)).toBeGreaterThan(0n);

    const lockRes = await request(app).post(`/api/v1/fx/quotes/${quoteRes.body.id}/lock`).set('Authorization', `Bearer ${user.accessToken}`);
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.status).toBe('locked');

    const convertRes = await request(app)
      .post(`/api/v1/fx/quotes/${quoteRes.body.id}/convert`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ sourceWalletId: sspWallet.id, targetWalletId: usdWallet.id });
    expect(convertRes.status).toBe(201);

    const usdBalance = await request(app).get(`/api/v1/wallets/${usdWallet.id}/balance`).set('Authorization', `Bearer ${user.accessToken}`);
    expect(usdBalance.body.ledgerMinor).toBe(quoteRes.body.targetAmountMinor);
  });

  it('rejects converting an expired quote', async () => {
    const user = await registerAndVerify();
    const sspWallet = await createActiveWallet(user.accessToken, 'SSP');
    const usdWallet = await createActiveWallet(user.accessToken, 'USD');
    await fundWallet(sspWallet.id, 'SSP', '1000.00');

    const quoteRes = await request(app)
      .post('/api/v1/fx/quotes')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ sourceCurrency: 'SSP', targetCurrency: 'USD', sourceAmountMinor: '10000' });

    // Force-expire it directly in the fake store (simulating time passing).
    const stored = fxQuoteStore._store.get(quoteRes.body.id);
    stored.expiresAt = new Date(Date.now() - 1000);
    fxQuoteStore._store.set(quoteRes.body.id, stored);

    const convertRes = await request(app)
      .post(`/api/v1/fx/quotes/${quoteRes.body.id}/convert`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ sourceWalletId: sspWallet.id, targetWalletId: usdWallet.id });
    expect(convertRes.status).toBe(409);
  });
});

describe('Admin ledger inspection (read-only) and controlled operations', () => {
  it('lets a finance_operator inspect a wallet and reverse a transaction, and blocks a customer from doing either', async () => {
    const owner = await registerAndVerify();
    const walletA = await createActiveWallet(owner.accessToken, 'SSP');
    const recipient = await registerAndVerify();
    const walletB = await createActiveWallet(recipient.accessToken, 'SSP');
    await fundWallet(walletA.id, 'SSP', '400.00');

    const transfer = await request(app)
      .post(`/api/v1/wallets/${walletA.id}/transfers`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ destinationWalletId: walletB.id, amountMinor: '10000', pin: '1234' });
    expect(transfer.status).toBe(201);

    const financeToken = tokenForRole('finance-op-1', ['finance_operator']);
    const approverToken = tokenForRole('finance-approver-1', ['finance_approver']);

    const inspect = await request(app).get(`/api/v1/admin/ledger/wallets/${walletA.id}`).set('Authorization', `Bearer ${financeToken}`);
    expect(inspect.status).toBe(200);
    expect(inspect.body.balances.ledgerMinor).toBe('30000');

    const customerInspect = await request(app).get(`/api/v1/admin/ledger/wallets/${walletA.id}`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(customerInspect.status).toBe(403);

    // Maker-checker (M10): a finance_operator can only file a reversal request, not execute it directly.
    const reverse = await request(app)
      .post(`/api/v1/admin/ledger/transactions/${transfer.body.transactionId}/reverse`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'test reversal' });
    expect(reverse.status).toBe(202);
    expect(reverse.body.status).toBe('pending');

    // The same actor cannot also be the checker on their own request.
    const selfApprove = await request(app)
      .post(`/api/v1/admin/approvals/${reverse.body.id}/decision`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ decision: 'approve' });
    expect(selfApprove.status).toBe(403);

    // A different finance_approver completes it.
    const decide = await request(app)
      .post(`/api/v1/admin/approvals/${reverse.body.id}/decision`)
      .set('Authorization', `Bearer ${approverToken}`)
      .send({ decision: 'approve' });
    expect(decide.status).toBe(200);
    expect(decide.body.status).toBe('approved');

    const balanceAfterReversal = await request(app).get(`/api/v1/wallets/${walletA.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    expect(balanceAfterReversal.body.ledgerMinor).toBe('40000'); // back to the funded 400.00
  });

  it('supports reconciliation: recomputed ledger balance matches the cached figure', async () => {
    const owner = await registerAndVerify();
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    await fundWallet(wallet.id, 'SSP', '77.77');

    const financeToken = tokenForRole('finance-op-2', ['finance_operator']);
    const reconcile = await request(app).get(`/api/v1/admin/ledger/wallets/${wallet.id}/reconcile`).set('Authorization', `Bearer ${financeToken}`);
    expect(reconcile.status).toBe(200);
    expect(reconcile.body.matches).toBe(true);
  });
});
