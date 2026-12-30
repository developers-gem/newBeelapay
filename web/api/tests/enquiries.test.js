import './helpers/testEnv.js';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createFakeCollection } from './helpers/fakeCollection.js';

const enquiryStore = createFakeCollection();
const auditStore = createFakeCollection();
const userStore = createFakeCollection();

vi.mock('../src/models/enquiry.model.js', () => ({ Enquiry: enquiryStore }));
vi.mock('../src/models/auditEvent.model.js', () => ({ AuditEvent: auditStore }));
vi.mock('../src/models/user.model.js', () => ({ User: userStore }));

const { createApp } = await import('../src/app.js');
const app = createApp();

const valid = { name: 'Achol Deng', phone: '+211 912 345 678', email: '', topic: 'early_access', message: 'I would like early access, please.' };
const send = (body) => request(app).post('/api/v1/enquiries').send(body);

async function tokenFor(role) {
  const user = await userStore.create({ status: 'active', roles: [role] });
  return jwt.sign({ sub: user.id, roles: [role] }, process.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
}

beforeEach(async () => {
  await enquiryStore.deleteMany();
  await auditStore.deleteMany();
});

describe('Website enquiries', () => {
  it('stores a message sent without signing in and returns none of it', async () => {
    const res = await send(valid);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ received: true });
    const [stored] = await enquiryStore.find();
    expect(stored).toMatchObject({ name: 'Achol Deng', phone: '+211 912 345 678', email: null, status: 'new' });
  });

  it('needs a way to reply, a known topic and a real message', async () => {
    for (const bad of [{ phone: '' }, { topic: 'nope' }, { message: 'hi' }, { email: 'not-an-email' }]) {
      expect((await send({ ...valid, ...bad })).status).toBe(400);
    }
    expect(await enquiryStore.countDocuments()).toBe(0);
  });

  it('drops a message whose hidden field is filled in, without saying so', async () => {
    expect((await send({ ...valid, companyWebsite: 'https://spam.example' })).status).toBe(201);
    expect(await enquiryStore.countDocuments()).toBe(0);
  });

  it('lets support read and close enquiries, and records who did', async () => {
    await send(valid);
    const auth = { Authorization: `Bearer ${await tokenFor('support')}` };
    const list = await request(app).get('/api/v1/admin/enquiries?status=new').set(auth);
    expect(list.body.enquiries).toHaveLength(1);

    const closed = await request(app).patch(`/api/v1/admin/enquiries/${list.body.enquiries[0].id}`).set(auth).send({ status: 'handled' });
    expect(closed.body.status).toBe('handled');
    expect((await request(app).get('/api/v1/admin/enquiries?status=new').set(auth)).body.enquiries).toHaveLength(0);
    expect((await auditStore.find())[0]).toMatchObject({ action: 'enquiry.status_changed' });
  });

  it('keeps enquiries from customers and visitors', async () => {
    const customer = { Authorization: `Bearer ${await tokenFor('customer')}` };
    expect((await request(app).get('/api/v1/admin/enquiries').set(customer)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/enquiries')).status).toBe(401);
  });

  it('accepts browser requests from the website only', async () => {
    const origin = async (o) => (await request(app).options('/api/v1/enquiries').set('Origin', o)).headers['access-control-allow-origin'];
    expect(await origin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(await origin('https://evil.example')).toBeUndefined();
  });
});
