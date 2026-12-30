// Production-readiness audit (performance pass). This is a smoke-level
// concurrency/latency check, not a substitute for a dedicated load-testing
// tool (k6/Artillery) against a deployed environment with a real MongoDB —
// no mongod binary is available in this sandbox (documented repo-wide
// limitation). What this DOES give real, executed evidence of: how the app
// behaves under concurrent request bursts against the real Postgres ledger
// and the in-memory Mongo fakes, and that correctness holds (no double
// posting, no dropped requests, no unhandled errors) under load, not just
// one request at a time. Latency numbers here reflect this sandbox's CPU
// and the fake Mongo collections' O(n) scans, not production Mongo/infra
// performance — reported as "what we measured here", not a production SLA.
import './helpers/testEnv.js';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createFakeCollection } from './helpers/fakeCollection.js';

// Same model-mock set as tests/financialCore.test.js (this test exercises
// the same wallet/transfer/deposit code paths and needs every model those
// paths touch mocked, or an unmocked Mongoose model tries to actually talk
// to a MongoDB connection that doesn't exist in this sandbox).
const userStore = createFakeCollection();
const refreshTokenStore = createFakeCollection();
const deviceStore = createFakeCollection();
const otpStore = createFakeCollection();
const auditStore = createFakeCollection();
const smsConfigStore = createFakeCollection();
const smsMessageStore = createFakeCollection();
const walletStore = createFakeCollection();
const familyStore = createFakeCollection();
const familyMemberStore = createFakeCollection();
const familyInvitationStore = createFakeCollection();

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

const { createApp } = await import('../src/app.js');

let app;
beforeAll(() => {
  app = createApp();
});

async function registerAndVerify() {
  const phone = `+2119${Math.floor(10000000 + Math.random() * 89999999)}`;
  const password = 'Str0ng!Passw0rd';
  const registerRes = await request(app).post('/api/v1/auth/register').send({
    phone,
    password,
    legalName: 'Load Test User',
    residenceCountry: 'SS',
  });
  // NODE_ENV=test exposes the OTP as devCode (see smsAdapter.js) — same
  // test-mode backdoor the rest of the suite uses, not a production path.
  await request(app).post('/api/v1/auth/otp/verify').send({ phone, code: registerRes.body.devCode, purpose: 'registration' });
  const login = await request(app).post('/api/v1/auth/login').send({ phone, password });
  await request(app).post('/api/v1/auth/pin').set('Authorization', `Bearer ${login.body.accessToken}`).send({ pin: '1234' });
  return { phone, accessToken: login.body.accessToken };
}

describe('Performance / concurrency smoke pass (production-readiness audit)', () => {
  it('serves 50 concurrent health-check requests with no errors and reports real measured latency', async () => {
    const N = 50;
    const start = Date.now();
    const results = await Promise.all(Array.from({ length: N }, () => request(app).get('/api/v1/health')));
    const elapsedMs = Date.now() - start;
    // 503 is the correct, honest response here — Mongo is intentionally not
    // connected in this unit-test harness (see tests/health.test.js); the
    // point of this check is that every one of the 50 concurrent requests
    // got a well-formed response at all, not that the dependency is "up".
    const failures = results.filter((r) => ![200, 503].includes(r.status));
    expect(failures).toHaveLength(0);
    // eslint-disable-next-line no-console
    console.log(`[perf] ${N} concurrent GET /health: ${elapsedMs}ms total, ${(elapsedMs / N).toFixed(1)}ms/request avg (wall-clock, not per-request latency)`);
    expect(elapsedMs).toBeLessThan(10_000);
  });

  it('handles 20 concurrent authenticated wallet-creation requests from 20 different users correctly', async () => {
    const users = await Promise.all(Array.from({ length: 20 }, () => registerAndVerify()));
    const start = Date.now();
    const results = await Promise.all(
      users.map((u) =>
        request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${u.accessToken}`).send({ currency: 'SSP' }),
      ),
    );
    const elapsedMs = Date.now() - start;
    const failures = results.filter((r) => r.status !== 201);
    expect(failures).toHaveLength(0);
    // Every created wallet must have a distinct id — no cross-request state bleed.
    const ids = new Set(results.map((r) => r.body.id));
    expect(ids.size).toBe(20);
    // eslint-disable-next-line no-console
    console.log(`[perf] 20 concurrent authenticated wallet creations: ${elapsedMs}ms total, ${(elapsedMs / 20).toFixed(1)}ms/request avg`);
  }, 30_000);

  it('holds correctness under 10 concurrent transfers hitting the same two wallets (no lost updates, final balance exact)', async () => {
    const owner = await registerAndVerify();
    const other = await registerAndVerify();

    const createA = await request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${owner.accessToken}`).send({ currency: 'SSP' });
    const createB = await request(app).post('/api/v1/wallets').set('Authorization', `Bearer ${other.accessToken}`).send({ currency: 'SSP' });
    const walletA = createA.body;
    const walletB = createB.body;
    await request(app).post(`/api/v1/wallets/${walletA.id}/activate`).set('Authorization', `Bearer ${owner.accessToken}`);
    await request(app).post(`/api/v1/wallets/${walletB.id}/activate`).set('Authorization', `Bearer ${other.accessToken}`);

    // Fund wallet A directly through the ledger posting service, the same
    // established pattern tests/payments.test.js uses for scenarios that
    // need a pre-funded wallet but aren't themselves testing the deposit
    // HTTP flow (which has its own dedicated, already-passing coverage).
    const { postJournal, getOrCreateAccount } = await import('@beelapay/financial-core');
    const { walletAccountCode, suspenseBankFundingAccountCode } = await import('@beelapay/financial-core/src/chartOfAccounts.js');
    const { toMinorUnits } = await import('@beelapay/financial-core/src/money.js');
    await getOrCreateAccount({ code: walletAccountCode(walletA.id, 'SSP'), type: 'liability', currency: 'SSP', ownerType: 'customer', ownerId: walletA.id });
    await postJournal({
      type: 'payment',
      idempotencyKey: `test-fund-${randomUUID()}`,
      correlationId: `test-fund-${randomUUID()}`,
      legs: [
        { accountCode: suspenseBankFundingAccountCode('SSP'), currency: 'SSP', ownerType: 'internal', direction: 'debit', amountMinorUnits: toMinorUnits('400000.00', 'SSP') },
        { accountCode: walletAccountCode(walletA.id, 'SSP'), currency: 'SSP', ownerType: 'customer', ownerId: walletA.id, direction: 'credit', amountMinorUnits: toMinorUnits('400000.00', 'SSP'), walletId: walletA.id },
      ],
    });

    const N = 10;
    const perTransfer = 1_000_00; // 1,000.00 SSP in minor units, as a number for arithmetic below
    const start = Date.now();
    const results = await Promise.all(
      Array.from({ length: N }, () =>
        request(app)
          .post(`/api/v1/wallets/${walletA.id}/transfers`)
          .set('Authorization', `Bearer ${owner.accessToken}`)
          .set('Idempotency-Key', randomUUID())
          .send({ destinationWalletId: walletB.id, amountMinor: String(perTransfer), memo: 'load test', pin: '1234' }),
      ),
    );
    const elapsedMs = Date.now() - start;
    const failures = results.filter((r) => r.status !== 201);
    expect(failures).toHaveLength(0);

    const balanceA = await request(app).get(`/api/v1/wallets/${walletA.id}/balance`).set('Authorization', `Bearer ${owner.accessToken}`);
    const balanceB = await request(app).get(`/api/v1/wallets/${walletB.id}/balance`).set('Authorization', `Bearer ${other.accessToken}`);
    expect(balanceA.body.ledgerMinor).toBe(String(40_000_000 - perTransfer * N));
    expect(balanceB.body.ledgerMinor).toBe(String(perTransfer * N));
    // eslint-disable-next-line no-console
    console.log(`[perf] ${N} concurrent transfers between the same two wallets: ${elapsedMs}ms total, ${(elapsedMs / N).toFixed(1)}ms/request avg; final balances exact`);
  }, 30_000);
});
