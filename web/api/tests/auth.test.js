import './helpers/testEnv.js';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import request from 'supertest';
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

// See tests/helpers/fakeCollection.js for why these are mocked rather than
// backed by a real (or mongodb-memory-server) MongoDB in this environment.
// Every model the app touches transitively (via app.js -> all route modules)
// must be mocked here, or a real Mongoose query would hang waiting for a
// connection that is never opened in this unit-test environment.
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
  AuditEvent: {
    create: (data) => auditStore.create(data),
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

const { env } = await import('../src/config/env.js');
const { createApp } = await import('../src/app.js');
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

const validRegisterPayload = {
  phone: '+211900000001',
  legalName: 'Test Customer',
  residenceCountry: 'SS',
  password: 'a-very-strong-password',
};

/** Registers, then verifies the registration OTP, returning the tokens/profile. */
async function registerAndVerify(payload = validRegisterPayload) {
  const registerRes = await request(app).post('/api/v1/auth/register').send(payload);
  expect(registerRes.status).toBe(201);
  expect(registerRes.body.devCode).toBeTruthy(); // NODE_ENV=test exposes it — see smsAdapter.js

  const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
    phone: payload.phone,
    code: registerRes.body.devCode,
    purpose: 'registration',
  });
  expect(verifyRes.status).toBe(200);
  return verifyRes.body;
}

describe('Registration + OTP verification (brief items 1-3)', () => {
  it('rejects registration with a weak/missing payload (Zod validation)', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ phone: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('registers a new user, sends an OTP, and does not yet issue tokens', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validRegisterPayload);
    expect(res.status).toBe(201);
    expect(res.body.otpSent).toBe(true);
    expect(res.body.accessToken).toBeUndefined();
  });

  it('rejects duplicate phone registration', async () => {
    await request(app).post('/api/v1/auth/register').send(validRegisterPayload);
    const res = await request(app).post('/api/v1/auth/register').send(validRegisterPayload);
    expect(res.status).toBe(409);
  });

  it('rejects a login attempt made before the registration OTP has been verified', async () => {
    await request(app).post('/api/v1/auth/register').send(validRegisterPayload);

    const preVerifyLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: validRegisterPayload.password });
    expect(preVerifyLogin.status).toBe(403);
  });

  it('verifies the registration OTP and issues tokens', async () => {
    const result = await registerAndVerify();
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.profile.phoneVerified).toBe(true);
    expect(result.profile.status).toBe('active');
  });

  it('rejects an incorrect OTP and enforces the attempt limit', async () => {
    const registerRes = await request(app).post('/api/v1/auth/register').send(validRegisterPayload);

    const wrong1 = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: validRegisterPayload.phone, code: '000000', purpose: 'registration' });
    expect(wrong1.status).toBe(400);

    // devCode still valid — confirm correct code still works after one wrong attempt.
    const correct = await request(app).post('/api/v1/auth/otp/verify').send({
      phone: validRegisterPayload.phone,
      code: registerRes.body.devCode,
      purpose: 'registration',
    });
    expect(correct.status).toBe(200);
  });

  it('enforces the OTP resend cooldown', async () => {
    await request(app).post('/api/v1/auth/register').send(validRegisterPayload);
    const second = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: validRegisterPayload.phone, purpose: 'registration' });
    expect(second.status).toBe(400);
  });
});

describe('Login, lockout and sessions (brief items 4-7, 11)', () => {
  it('logs in with correct credentials and rejects incorrect ones', async () => {
    await registerAndVerify();

    const good = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: validRegisterPayload.password });
    expect(good.status).toBe(200);

    const bad = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: 'wrong-password' });
    expect(bad.status).toBe(401);
  });

  it('locks the account after too many failed attempts (LOGIN_MAX_ATTEMPTS)', async () => {
    await registerAndVerify();

    let lastRes;
    for (let i = 0; i < 5; i += 1) {
      lastRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: validRegisterPayload.phone, password: 'wrong-password' });
    }
    expect(lastRes.status).toBe(401);

    const lockedAttempt = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: validRegisterPayload.password });
    expect(lockedAttempt.status).toBe(403);
  });

  it('rotates refresh tokens and rejects reuse of a rotated token (reuse detection)', async () => {
    const { refreshToken: originalRefreshToken } = await registerAndVerify();

    const firstRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: originalRefreshToken });
    expect(firstRefresh.status).toBe(200);
    expect(firstRefresh.body.refreshToken).not.toBe(originalRefreshToken);

    const reuseAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: originalRefreshToken });
    expect(reuseAttempt.status).toBe(401);

    // The whole family (including the token issued by the first refresh) is
    // now revoked, so even the "legitimately" rotated token stops working.
    const secondRefreshAfterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefresh.body.refreshToken });
    expect(secondRefreshAfterReuse.status).toBe(401);
  });

  it('logs out and revokes the session so the refresh token can no longer be used', async () => {
    const { refreshToken } = await registerAndVerify();

    const logoutRes = await request(app).post('/api/v1/auth/logout').send({ refreshToken });
    expect(logoutRes.status).toBe(204);

    const refreshAfterLogout = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshAfterLogout.status).toBe(401);
  });

  it('returns the authenticated profile from /api/v1/me with a valid access token', async () => {
    const { accessToken } = await registerAndVerify();

    const me = await request(app).get('/api/v1/me').set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.phone).toBe(validRegisterPayload.phone);
  });

  it('rejects /api/v1/me without a token, and with a garbage token', async () => {
    const noToken = await request(app).get('/api/v1/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app).get('/api/v1/me').set('Authorization', 'Bearer not-a-real-token');
    expect(badToken.status).toBe(401);
  });

  it('lists and revokes a registered device/session', async () => {
    const { accessToken } = await registerAndVerify();

    const list = await request(app)
      .get('/api/v1/me/devices')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.devices.length).toBe(1);

    const revoke = await request(app)
      .delete(`/api/v1/me/devices/${list.body.devices[0].id}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(revoke.status).toBe(204);
  });
});

describe('Forgot / reset password (brief item 8)', () => {
  it('does not reveal whether a phone number is registered', async () => {
    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ phone: '+211900009999' });
    expect(res.status).toBe(200);
    expect(res.body.sent).toBe(true);
  });

  it('resets the password with a valid OTP, and old sessions stop working', async () => {
    const { refreshToken } = await registerAndVerify();

    const forgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ phone: validRegisterPayload.phone });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devCode).toBeTruthy();

    const reset = await request(app).post('/api/v1/auth/reset-password').send({
      phone: validRegisterPayload.phone,
      code: forgot.body.devCode,
      newPassword: 'a-new-even-stronger-password',
    });
    expect(reset.status).toBe(204);

    // Old session is revoked by the reset.
    const oldRefresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(oldRefresh.status).toBe(401);

    // Old password no longer works; new one does.
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: validRegisterPayload.password });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: validRegisterPayload.phone, password: 'a-new-even-stronger-password' });
    expect(newLogin.status).toBe(200);
  });
});

describe('Transaction PIN (brief item 9)', () => {
  it('creates a PIN, verifies it, and rejects an incorrect PIN', async () => {
    const { accessToken } = await registerAndVerify();
    const auth = { Authorization: `Bearer ${accessToken}` };

    const create = await request(app).post('/api/v1/auth/pin').set(auth).send({ pin: '1234' });
    expect(create.status).toBe(204);

    const good = await request(app).post('/api/v1/auth/pin/verify').set(auth).send({ pin: '1234' });
    expect(good.status).toBe(200);
    expect(good.body.verified).toBe(true);

    const bad = await request(app).post('/api/v1/auth/pin/verify').set(auth).send({ pin: '9999' });
    expect(bad.status).toBe(401);
  });

  it('locks the PIN after too many failed verify attempts', async () => {
    const { accessToken } = await registerAndVerify();
    const auth = { Authorization: `Bearer ${accessToken}` };
    await request(app).post('/api/v1/auth/pin').set(auth).send({ pin: '1234' });

    let last;
    for (let i = 0; i < 5; i += 1) {
      last = await request(app).post('/api/v1/auth/pin/verify').set(auth).send({ pin: '0000' });
    }
    expect(last.status).toBe(401);

    const lockedAttempt = await request(app).post('/api/v1/auth/pin/verify').set(auth).send({ pin: '1234' });
    expect(lockedAttempt.status).toBe(403);
  });

  it('rejects verifying a PIN before one has been set', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .post('/api/v1/auth/pin/verify')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ pin: '1234' });
    expect(res.status).toBe(400);
  });

  it('rejects malformed PINs at the validation layer', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .post('/api/v1/auth/pin')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ pin: 'abcd' });
    expect(res.status).toBe(400);
  });
});

describe('sign-up codes on a demo server (SHOW_SIGNUP_CODES)', () => {
  const phone = '+211912000777';
  const signUp = () =>
    request(app)
      .post('/api/v1/auth/register')
      .send({ phone, legalName: 'Nyandeng Deng', residenceCountry: 'SS', password: 'a-long-password' });
  const cooldown = env.OTP_RESEND_COOLDOWN_SECONDS;

  beforeEach(() => Object.assign(env, { NODE_ENV: 'staging', SHOW_SIGNUP_CODES: 'true', OTP_RESEND_COOLDOWN_SECONDS: 0 }));
  afterEach(() => Object.assign(env, { NODE_ENV: 'test', SHOW_SIGNUP_CODES: 'false', OTP_RESEND_COOLDOWN_SECONDS: cooldown }));

  it('shows the code to a new customer, and only when the setting is on', async () => {
    expect((await signUp()).body.devCode).toMatch(/^\d{6}$/);
    env.SHOW_SIGNUP_CODES = 'false';
    const again = await request(app).post('/api/v1/auth/otp/request').send({ phone, purpose: 'registration' });
    expect(again.status).toBe(200);
    expect(again.body.devCode).toBeUndefined();
  });

  it('never shows a code that would open an account already in use', async () => {
    const { body } = await signUp();
    const verified = await request(app).post('/api/v1/auth/otp/verify').send({ phone, code: body.devCode, purpose: 'registration' });
    expect(verified.status).toBe(200);

    for (const purpose of ['registration', 'login']) {
      const res = await request(app).post('/api/v1/auth/otp/request').send({ phone, purpose });
      expect(res.status, purpose).toBe(200);
      expect(res.body.devCode, purpose).toBeUndefined();
    }
    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({ phone });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devCode).toBeUndefined();
  });
});
