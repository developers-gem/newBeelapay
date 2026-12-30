import './helpers/testEnv.js';
import { describe, it, expect, beforeEach, vi } from 'vitest';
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
  phone: '+211900000002',
  legalName: 'Profile Customer',
  residenceCountry: 'SS',
  password: 'a-very-strong-password',
};

async function registerAndVerify() {
  const registerRes = await request(app).post('/api/v1/auth/register').send(payload);
  const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
    phone: payload.phone,
    code: registerRes.body.devCode,
    purpose: 'registration',
  });
  return verifyRes.body;
}

describe('Profile management (brief item 10)', () => {
  it('updates allowed profile fields', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ legalName: 'Updated Name', preferredLanguage: 'fr' });
    expect(res.status).toBe(200);
    expect(res.body.legalName).toBe('Updated Name');
    expect(res.body.preferredLanguage).toBe('fr');
  });

  it('rejects an empty profile update payload', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .patch('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('rejects a profile update without authentication', async () => {
    const res = await request(app).patch('/api/v1/me').send({ legalName: 'X' });
    expect(res.status).toBe(401);
  });
});

describe('Consent management (brief item 13)', () => {
  it('grants and later revokes a consent, and lists current consents', async () => {
    const { accessToken } = await registerAndVerify();
    const auth = { Authorization: `Bearer ${accessToken}` };

    const grant = await request(app)
      .post('/api/v1/me/consents')
      .set(auth)
      .send({ type: 'marketing_communications', granted: true });
    expect(grant.status).toBe(200);
    expect(grant.body.consents).toHaveLength(1);
    expect(grant.body.consents[0].granted).toBe(true);

    const revoke = await request(app)
      .post('/api/v1/me/consents')
      .set(auth)
      .send({ type: 'marketing_communications', granted: false });
    expect(revoke.status).toBe(200);
    expect(revoke.body.consents).toHaveLength(1); // same type updated in place, not duplicated
    expect(revoke.body.consents[0].granted).toBe(false);

    const list = await request(app).get('/api/v1/me/consents').set(auth);
    expect(list.status).toBe(200);
    expect(list.body.consents).toHaveLength(1);
  });

  it('rejects an unknown consent type at the validation layer', async () => {
    const { accessToken } = await registerAndVerify();
    const res = await request(app)
      .post('/api/v1/me/consents')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ type: 'not_a_real_consent', granted: true });
    expect(res.status).toBe(400);
  });
});

describe('Device/session management (brief item 11)', () => {
  it('cannot revoke a device belonging to another user', async () => {
    const userA = await registerAndVerify();

    const otherPayload = { ...payload, phone: '+211900000003' };
    const registerB = await request(app).post('/api/v1/auth/register').send(otherPayload);
    const userB = (
      await request(app).post('/api/v1/auth/otp/verify').send({
        phone: otherPayload.phone,
        code: registerB.body.devCode,
        purpose: 'registration',
      })
    ).body;

    const devicesA = await request(app)
      .get('/api/v1/me/devices')
      .set('Authorization', `Bearer ${userA.accessToken}`);
    const deviceAId = devicesA.body.devices[0].id;

    const crossRevoke = await request(app)
      .delete(`/api/v1/me/devices/${deviceAId}`)
      .set('Authorization', `Bearer ${userB.accessToken}`);
    expect(crossRevoke.status).toBe(404); // not found *for this user*, not leaked as 403
  });
});
