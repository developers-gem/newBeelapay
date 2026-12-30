// Exercises the USSD gateway/session engine + ten USSD journeys (Module
// M09, *247#) and the SMS notification adapter — including the brief's
// explicit test list: failed USSD sessions, expired sessions, duplicate
// requests, incorrect PINs, and delayed SMS messages. Follows the same
// mocking pattern as payments.test.js/merchants.test.js.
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
function nextPhone() {
  phoneCounter += 1;
  return `+21192200${String(1000 + phoneCounter).slice(-4)}`;
}

async function registerAndVerify(phone = nextPhone()) {
  const payload = { phone, legalName: 'USSD Test User', residenceCountry: 'SS', password: 'a-very-strong-password' };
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

async function createAndActivateFamilySharedWallet(masterAccessToken) {
  const createFamily = await request(app).post('/api/v1/family').set('Authorization', `Bearer ${masterAccessToken}`).send({ name: 'USSD Test Family' });
  expect(createFamily.status).toBe(201);
  const activate = await request(app)
    .post(`/api/v1/wallets/${createFamily.body.sharedWalletId}/activate`)
    .set('Authorization', `Bearer ${masterAccessToken}`);
  expect(activate.status).toBe(200);
  return activate.body;
}

async function setPin(accessToken, pin = '1234') {
  const res = await request(app).post('/api/v1/auth/pin').set('Authorization', `Bearer ${accessToken}`).send({ pin });
  expect(res.status).toBe(204);
}

async function fundWallet(walletId, currency, amountDecimal) {
  const { randomUUID } = await import('node:crypto');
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

let sessionCounter = 0;
function nextSessionId() {
  sessionCounter += 1;
  return `ussd-sess-${sessionCounter}`;
}

async function dial(sessionId, phoneNumber, input = '') {
  const res = await request(app).post('/api/v1/ussd/session').send({ sessionId, phoneNumber, input });
  expect(res.status).toBe(200);
  return res.body; // { screen, sessionStatus }
}

describe('USSD session engine: welcome, registration, login (journeys 1-2)', () => {
  it('registers a brand-new phone number end to end and auto-activates its wallet', async () => {
    const sessionId = nextSessionId();
    const phone = nextPhone();

    const welcome = await dial(sessionId, phone);
    expect(welcome.screen).toMatch(/^CON Welcome to BeelaPay/);

    const menu = await dial(sessionId, phone, '1');
    expect(menu.screen).toMatch(/Enter your full name/);

    const namePrompt = await dial(sessionId, phone, 'Akuch Deng');
    expect(namePrompt.screen).toMatch(/Set a 4-digit transaction PIN/);

    const confirmPrompt = await dial(sessionId, phone, '2468');
    expect(confirmPrompt.screen).toMatch(/Re-enter your 4-digit PIN/);

    const done = await dial(sessionId, phone, '2468');
    expect(done.screen).toMatch(/^END Registration successful/);
    expect(done.sessionStatus).toBe('completed');

    const user = await userStore.findOne({ phone });
    expect(user).toBeTruthy();
    expect(user.phoneVerified).toBe(true);
    expect(user.status).toBe('active');

    const wallets = await walletStore.find({ ownerUserId: user.id });
    expect(wallets).toHaveLength(1);
    expect(wallets[0].status).toBe('active'); // auto-activated — no other channel exists to do this for a USSD-only customer

    // A registration-confirmation SMS was sent.
    const smsMessages = await smsMessageStore.find({ to: phone });
    expect(smsMessages.some((m) => m.type === 'registration_confirmation')).toBe(true);
  });

  it('rejects re-registering an already-registered phone number', async () => {
    const phone = nextPhone();
    const sessionId1 = nextSessionId();
    await dial(sessionId1, phone);
    await dial(sessionId1, phone, '1');
    await dial(sessionId1, phone, 'First User');
    await dial(sessionId1, phone, '1111');
    await dial(sessionId1, phone, '1111');

    // Dialing in again with the same, now-registered phone number routes
    // straight to the login/PIN prompt rather than the registration menu —
    // this IS how re-registration is prevented, before the user even gets
    // a chance to pick "1. Register" again.
    const sessionId2 = nextSessionId();
    const welcomeAgain = await dial(sessionId2, phone);
    expect(welcomeAgain.screen).toMatch(/Welcome back to BeelaPay/);
  });

  it('defends against two concurrent registration sessions racing for the same phone number', async () => {
    const phone = nextPhone();

    // Both sessions reach confirm_pin before either has actually created
    // the User record, so the welcome-step lookup can't catch this case —
    // handleRegister's own re-check at confirm_pin time is what prevents a
    // second account for the same phone.
    const sessionA = nextSessionId();
    await dial(sessionA, phone);
    await dial(sessionA, phone, '1');
    await dial(sessionA, phone, 'First Racer');
    await dial(sessionA, phone, '1111');

    const sessionB = nextSessionId();
    await dial(sessionB, phone);
    await dial(sessionB, phone, '1');
    await dial(sessionB, phone, 'Second Racer');
    await dial(sessionB, phone, '2222');

    const winner = await dial(sessionA, phone, '1111');
    expect(winner.screen).toMatch(/^END Registration successful/);

    const loser = await dial(sessionB, phone, '2222');
    expect(loser.screen).toMatch(/An account already exists/);
    expect(loser.sessionStatus).toBe('aborted');
  });

  it('logs an existing customer straight into the main menu with the correct PIN, after web registration', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');

    const sessionId = nextSessionId();
    const welcome = await dial(sessionId, owner.phone);
    expect(welcome.screen).toMatch(/Welcome back to BeelaPay/);

    const menu = await dial(sessionId, owner.phone, '1234');
    expect(menu.screen).toMatch(/1\. Balance/);
    expect(menu.sessionStatus).toBe('active');
  });

  it('an account in a non-active status cannot log in', async () => {
    const owner = await registerAndVerify();
    const user = await userStore.findOne({ phone: owner.phone });
    user.status = 'suspended';
    await user.save();

    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    const result = await dial(sessionId, owner.phone, '');
    // Re-dialing re-reads the same 'start' step, which re-evaluates the account status.
    void result;
    const fresh = await dial(nextSessionId(), owner.phone);
    expect(fresh.screen).toMatch(/Your account is suspended/);
    expect(fresh.sessionStatus).toBe('aborted');
  });
});

describe('Incorrect PINs, retry handling, and failed/duplicate USSD sessions', () => {
  async function registeredCustomer() {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');
    return owner;
  }

  it('retries an incorrect PIN up to the configured limit, then aborts the session (brief: "incorrect PINs", "retry handling")', async () => {
    const owner = await registeredCustomer();
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);

    const attempt1 = await dial(sessionId, owner.phone, '0000');
    expect(attempt1.screen).toMatch(/Incorrect PIN/);
    expect(attempt1.sessionStatus).toBe('active');

    const attempt2 = await dial(sessionId, owner.phone, '1111');
    expect(attempt2.screen).toMatch(/Incorrect PIN/);
    expect(attempt2.sessionStatus).toBe('active');

    // USSD_MAX_RETRIES_PER_STEP = 3: the third wrong attempt aborts.
    const attempt3 = await dial(sessionId, owner.phone, '2222');
    expect(attempt3.screen).toMatch(/Too many incorrect PIN attempts/);
    expect(attempt3.sessionStatus).toBe('aborted');

    // A session in a terminal state never accepts further input.
    const after = await dial(sessionId, owner.phone, '1234');
    expect(after.screen).toMatch(/session has ended/);
  });

  it('does not re-run (double-count) an identical retried request — the no-duplicate-execution guard (brief: "duplicate requests")', async () => {
    const owner = await registeredCustomer();
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);

    const first = await dial(sessionId, owner.phone, '9999'); // wrong PIN
    expect(first.screen).toMatch(/Incorrect PIN/);

    const storedAfterFirst = await ussdSessionStore.findOne({ sessionId });
    expect(storedAfterFirst.retryCount).toBe(1);

    // The exact same (flow, step, input) resent — simulates a dropped
    // response causing a handset/aggregator retry under low connectivity.
    const replay = await dial(sessionId, owner.phone, '9999');
    expect(replay.screen).toBe(first.screen);

    const storedAfterReplay = await ussdSessionStore.findOne({ sessionId });
    expect(storedAfterReplay.retryCount).toBe(1); // NOT incremented a second time
  });

  it('never re-executes a money-moving transaction after it has already settled, even if the client resends the exact same confirmation request (brief: "no duplicate transaction execution")', async () => {
    const owner = await registeredCustomer();
    const family = await createAndActivateFamilySharedWallet(owner.accessToken);
    void family;
    const ownWallet = (await walletStore.find({ ownerUserId: owner.userId }))[0];
    await fundWallet(ownWallet.id, 'SSP', '500.00');

    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    await dial(sessionId, owner.phone, '1234'); // login -> main menu
    await dial(sessionId, owner.phone, '4'); // Transfer
    await dial(sessionId, owner.phone, '1'); // to family wallet
    await dial(sessionId, owner.phone, '50'); // 50 SSP

    const confirm = await dial(sessionId, owner.phone, '1234');
    expect(confirm.screen).toMatch(/Transaction successful/);
    expect(confirm.sessionStatus).toBe('completed');

    const paymentsAfterFirst = await paymentStore.find({ initiatedByUserId: owner.userId });
    expect(paymentsAfterFirst).toHaveLength(1);
    expect(paymentsAfterFirst[0].status).toBe('settled');

    // The client never saw the response (dropped over a flaky connection)
    // and resends the identical confirmation request.
    const resend = await dial(sessionId, owner.phone, '1234');
    expect(resend.screen).toMatch(/session has ended/);

    const paymentsAfterResend = await paymentStore.find({ initiatedByUserId: owner.userId });
    expect(paymentsAfterResend).toHaveLength(1); // still exactly one — money moved only once
  });

  it('expires an idle session and rejects further input against it (brief: "session expiry", "expired USSD sessions")', async () => {
    const owner = await registeredCustomer();
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    await dial(sessionId, owner.phone, '1234'); // login -> main menu, ACTIVE

    const stored = await ussdSessionStore.findOne({ sessionId });
    expect(stored.status).toBe('active');
    stored.expiresAt = new Date(Date.now() - 1000); // force the idle TTL to have elapsed
    await stored.save();

    const timedOut = await dial(sessionId, owner.phone, '1'); // Balance
    expect(timedOut.screen).toMatch(/session timed out/);
    expect(timedOut.sessionStatus).toBe('expired');

    const again = await dial(sessionId, owner.phone, '1');
    expect(again.screen).toMatch(/session has ended/);
  });

  it('aborts after too many invalid main-menu selections (retry handling on a non-PIN step)', async () => {
    const owner = await registeredCustomer();
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    await dial(sessionId, owner.phone, '1234'); // main menu

    const first = await dial(sessionId, owner.phone, '9'); // invalid
    expect(first.sessionStatus).toBe('active');
    const second = await dial(sessionId, owner.phone, '77'); // invalid
    expect(second.sessionStatus).toBe('active');
    const third = await dial(sessionId, owner.phone, 'x'); // invalid — 3rd strike
    expect(third.sessionStatus).toBe('aborted');
    expect(third.screen).toMatch(/Too many invalid attempts/);
  });
});

describe('Balance, history, beneficiaries, transfer, payment, PIN change, help (journeys 3-10)', () => {
  async function loggedInSession(owner) {
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    await dial(sessionId, owner.phone, '1234');
    return sessionId;
  }

  it('shows balance across the customer\'s wallets (journey 3)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    await fundWallet(wallet.id, 'SSP', '250.00');

    const sessionId = await loggedInSession(owner);
    const balance = await dial(sessionId, owner.phone, '1');
    expect(balance.screen).toMatch(/Your balances/);
    expect(balance.screen).toMatch(/250(\.00)? SSP/);
    expect(balance.sessionStatus).toBe('completed');
  });

  it('shows recent transaction history (journey 4)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    const wallet = await createActiveWallet(owner.accessToken, 'SSP');
    await fundWallet(wallet.id, 'SSP', '100.00');

    const sessionId = await loggedInSession(owner);
    const history = await dial(sessionId, owner.phone, '2');
    expect(history.screen).toMatch(/Recent transactions/);
  });

  it('adds and lists a beneficiary (journey 5)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');
    const counterparty = await registerAndVerify();

    const sessionId = await loggedInSession(owner);
    const beneMenu = await dial(sessionId, owner.phone, '3');
    expect(beneMenu.screen).toMatch(/1\. List\n2\. Add/);

    const addPrompt = await dial(sessionId, owner.phone, '2');
    expect(addPrompt.screen).toMatch(/phone number/);
    const labelPrompt = await dial(sessionId, owner.phone, counterparty.phone);
    expect(labelPrompt.screen).toMatch(/short label/);
    const saved = await dial(sessionId, owner.phone, 'My Buddy');
    expect(saved.screen).toMatch(/Beneficiary saved/);

    const sessionId2 = await loggedInSession(owner);
    await dial(sessionId2, owner.phone, '3');
    const list = await dial(sessionId2, owner.phone, '1');
    expect(list.screen).toMatch(/My Buddy/);
  });

  it('transfers to another BeelaPay user by phone number (journey 6, P2P leg)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    const ownWallet = await createActiveWallet(owner.accessToken, 'SSP');
    await fundWallet(ownWallet.id, 'SSP', '500.00');

    const recipient = await registerAndVerify();
    await createActiveWallet(recipient.accessToken, 'SSP');

    const sessionId = await loggedInSession(owner);
    await dial(sessionId, owner.phone, '4'); // Transfer
    const phonePrompt = await dial(sessionId, owner.phone, '2'); // to another BeelaPay user
    expect(phonePrompt.screen).toMatch(/recipient's BeelaPay phone number/);
    await dial(sessionId, owner.phone, recipient.phone);
    await dial(sessionId, owner.phone, '75');
    const confirm = await dial(sessionId, owner.phone, '1234');
    expect(confirm.screen).toMatch(/Transaction successful/);
  });

  it('pays a merchant by typed QR/payment reference (journey 7), with transaction confirmation via PIN (journey 8)', async () => {
    // Set up an active merchant with an open payment request.
    const merchantOwner = await registerAndVerify();
    const registerMerchantRes = await request(app)
      .post('/api/v1/merchants')
      .set('Authorization', `Bearer ${merchantOwner.accessToken}`)
      .send({ businessName: 'USSD Test Shop', businessType: 'sole_proprietor', businessCategory: 'retail', contactPhone: '+211922222222' });
    const merchant = registerMerchantRes.body;
    const doc = await request(app)
      .post('/api/v1/kyc/documents')
      .set('Authorization', `Bearer ${merchantOwner.accessToken}`)
      .field('docType', 'business_registration_certificate')
      .attach('file', Buffer.from('x'), { filename: 'cert.jpg', contentType: 'image/jpeg' });
    await request(app)
      .post(`/api/v1/merchants/${merchant.id}/kyb/submit`)
      .set('Authorization', `Bearer ${merchantOwner.accessToken}`)
      .send({ documentIds: [doc.body.id] });
    const complianceToken = tokenForRole('compliance-officer', ['compliance']);
    await request(app)
      .post(`/api/v1/admin/merchants/${merchant.id}/kyb-decision`)
      .set('Authorization', `Bearer ${complianceToken}`)
      .send({ decision: 'approve' });

    const paymentRequestRes = await request(app)
      .post(`/api/v1/merchants/${merchant.id}/payment-requests`)
      .set('Authorization', `Bearer ${merchantOwner.accessToken}`)
      .send({ currency: 'SSP', amountMinor: '30000' });
    const paymentRequest = paymentRequestRes.body;

    const customer = await registerAndVerify();
    await setPin(customer.accessToken, '1234');
    const customerWallet = await createActiveWallet(customer.accessToken, 'SSP');
    await fundWallet(customerWallet.id, 'SSP', '1000.00');

    const sessionId = await loggedInSession(customer);
    const payMenu = await dial(sessionId, customer.phone, '5'); // Pay merchant
    expect(payMenu.screen).toMatch(/payment reference/i);
    const confirmScreen = await dial(sessionId, customer.phone, paymentRequest.reference.toLowerCase());
    expect(confirmScreen.screen).toMatch(/Pay USSD Test Shop/);
    const confirmed = await dial(sessionId, customer.phone, '1234'); // transaction confirmation = PIN entry
    expect(confirmed.screen).toMatch(/Transaction successful/);

    const settlements = await request(app)
      .get(`/api/v1/merchants/${merchant.id}/settlements`)
      .set('Authorization', `Bearer ${merchantOwner.accessToken}`);
    expect(settlements.body.settlements).toHaveLength(1);
  });

  it('changes the transaction PIN (journey 9)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');

    const sessionId = await loggedInSession(owner);
    const oldPinPrompt = await dial(sessionId, owner.phone, '6'); // Change PIN
    expect(oldPinPrompt.screen).toMatch(/current PIN/);
    const newPinPrompt = await dial(sessionId, owner.phone, '1234');
    expect(newPinPrompt.screen).toMatch(/new 4-digit PIN/);
    const confirmPrompt = await dial(sessionId, owner.phone, '5678');
    expect(confirmPrompt.screen).toMatch(/Re-enter your new PIN/);
    const done = await dial(sessionId, owner.phone, '5678');
    expect(done.screen).toMatch(/changed successfully/);

    // Logging in again now requires the NEW pin.
    const newSession = nextSessionId();
    await dial(newSession, owner.phone);
    const oldPinRejected = await dial(newSession, owner.phone, '1234');
    expect(oldPinRejected.screen).toMatch(/Incorrect PIN/);

    const anotherSession = nextSessionId();
    await dial(anotherSession, owner.phone);
    const newPinAccepted = await dial(anotherSession, owner.phone, '5678');
    expect(newPinAccepted.screen).toMatch(/1\. Balance/);
  });

  it('shows help and support (journey 10)', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');

    const sessionId = await loggedInSession(owner);
    const help = await dial(sessionId, owner.phone, '7');
    expect(help.screen).toMatch(/BeelaPay support/);
    expect(help.sessionStatus).toBe('completed');
  });
});

describe('Admin USSD session monitoring', () => {
  it('lists USSD sessions for support/ops troubleshooting', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    await createActiveWallet(owner.accessToken, 'SSP');
    const sessionId = nextSessionId();
    await dial(sessionId, owner.phone);
    await dial(sessionId, owner.phone, '1234');

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const res = await request(app).get('/api/v1/admin/ussd/sessions').set('Authorization', `Bearer ${financeToken}`);
    expect(res.status).toBe(200);
    expect(res.body.sessions.some((s) => s.sessionId === sessionId)).toBe(true);
  });

  it('an unauthorized role cannot view USSD sessions', async () => {
    const customerToken = tokenForRole('some-customer', ['customer']);
    const res = await request(app).get('/api/v1/admin/ussd/sessions').set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(403);
  });
});

describe('SMS notification adapter: typed messages and delayed/outage delivery simulation', () => {
  async function setSmsMode(mode, delayMs = 30) {
    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const res = await request(app)
      .patch('/api/v1/admin/sms/config')
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ mode, delayMs });
    expect(res.status).toBe(200);
    return res.body;
  }

  it('defaults to success mode and immediately delivers an OTP SMS', async () => {
    const config = await request(app).get('/api/v1/admin/sms/config').set('Authorization', `Bearer ${tokenForRole('ledger-viewer', ['finance_operator'])}`);
    expect(config.status).toBe(200);
    expect(config.body.mode).toBe('success');

    const phone = nextPhone();
    await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'SMS Test', residenceCountry: 'SS', password: 'a-very-strong-password' });

    const messages = await smsMessageStore.find({ to: phone });
    expect(messages).toHaveLength(1);
    expect(messages[0].type).toBe('otp');
    expect(messages[0].status).toBe('delivered');
  });

  it('simulates a delayed SMS: message is SENT immediately, then flips to DELIVERED only after the configured delay (brief: "simulate ... delayed SMS messages")', async () => {
    await setSmsMode('delayed', 50);
    const phone = nextPhone();
    await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'Delayed SMS Test', residenceCountry: 'SS', password: 'a-very-strong-password' });

    const justAfter = await smsMessageStore.find({ to: phone });
    expect(justAfter).toHaveLength(1);
    expect(justAfter[0].status).toBe('sent'); // not yet delivered

    await new Promise((resolve) => setTimeout(resolve, 150));

    const afterDelay = await smsMessageStore.find({ to: phone });
    expect(afterDelay[0].status).toBe('delivered');
    expect(afterDelay[0].deliveredAt).toBeTruthy();
  });

  it('simulates a gateway outage: message is marked FAILED immediately, but the underlying OTP/registration flow is unaffected (best-effort notification)', async () => {
    await setSmsMode('outage');
    const phone = nextPhone();
    const res = await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'Outage SMS Test', residenceCountry: 'SS', password: 'a-very-strong-password' });
    expect(res.status).toBe(201); // registration itself still succeeds

    const messages = await smsMessageStore.find({ to: phone });
    expect(messages).toHaveLength(1);
    expect(messages[0].status).toBe('failed');
    expect(messages[0].failureReason).toMatch(/outage/i);

    // The OTP code is still returned in the dev response (sandbox convenience),
    // so the user can still verify and complete registration even though the
    // "real" SMS channel is down — matches a real OTP provider outage, where
    // the account should not be unrecoverable.
    const verify = await request(app).post('/api/v1/auth/otp/verify').send({ phone, code: res.body.devCode, purpose: 'registration' });
    expect(verify.status).toBe(200);
  });

  it('sends a security-alert SMS when a transaction PIN is locked after too many failed attempts', async () => {
    const owner = await registerAndVerify();
    await setPin(owner.accessToken, '1234');
    for (let i = 0; i < env.PIN_MAX_ATTEMPTS; i += 1) {
      await request(app)
        .post('/api/v1/auth/pin/verify')
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .send({ pin: '0000' });
    }
    const messages = await smsMessageStore.find({ to: owner.phone });
    expect(messages.some((m) => m.type === 'security_alert')).toBe(true);
  });

  it('admin can list SMS messages for the monitoring dashboard', async () => {
    const phone = nextPhone();
    await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'Monitoring Test', residenceCountry: 'SS', password: 'a-very-strong-password' });

    const financeToken = tokenForRole('finance-op', ['finance_operator']);
    const res = await request(app).get('/api/v1/admin/sms/messages').set('Authorization', `Bearer ${financeToken}`).query({ to: phone });
    expect(res.status).toBe(200);
    expect(res.body.messages.some((m) => m.to === phone && m.type === 'otp')).toBe(true);
  });
});
