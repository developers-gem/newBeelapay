// The four BeelaPay Cards and a child's savings, against the real Postgres
// ledger and the in-memory Mongoose fakes. The one-time fee is on, because a
// card purchase can be a customer's first payment.
import { randomUUID } from 'node:crypto';
import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

vi.hoisted(() => {
  process.env.ONE_TIME_FEE_MINOR_SSP = '212500';
});
await import('./helpers/testEnv.js');

const fake = async (name) => ({ [name]: (await import('./helpers/fakeCollection.js')).createFakeCollection() });
vi.mock('../src/models/user.model.js', () => fake('User'));
vi.mock('../src/models/refreshToken.model.js', () => fake('RefreshToken'));
vi.mock('../src/models/device.model.js', () => fake('Device'));
vi.mock('../src/models/otp.model.js', () => fake('Otp'));
vi.mock('../src/models/auditEvent.model.js', () => fake('AuditEvent'));
vi.mock('../src/models/smsConfig.model.js', () => fake('SmsConfig'));
vi.mock('../src/models/smsMessage.model.js', () => fake('SmsMessage'));
vi.mock('../src/models/wallet.model.js', () => fake('Wallet'));
vi.mock('../src/models/platformSettings.model.js', () => fake('PlatformSettings'));
vi.mock('../src/models/savingsPlan.model.js', () => fake('SavingsPlan'));
vi.mock('../src/models/jobLock.model.js', () => fake('JobLock'));
vi.mock('../src/models/card.model.js', () => fake('Card'));
vi.mock('../src/models/family.model.js', () => fake('Family'));
vi.mock('../src/models/familyMember.model.js', () => fake('FamilyMember'));
vi.mock('../src/models/familyInvitation.model.js', () => fake('FamilyInvitation'));
vi.mock('../src/models/beneficiary.model.js', () => fake('Beneficiary'));
vi.mock('../src/models/payment.model.js', () => fake('Payment'));
vi.mock('../src/models/merchant.model.js', () => fake('Merchant'));
vi.mock('../src/models/merchantPaymentRequest.model.js', () => fake('MerchantPaymentRequest'));
vi.mock('../src/models/providerCallback.model.js', () => fake('ProviderCallback'));
vi.mock('../src/models/deadLetter.model.js', () => fake('DeadLetter'));
vi.mock('../src/models/providerConfig.model.js', () => fake('ProviderConfig'));
vi.mock('../src/models/notification.model.js', () => fake('Notification'));
vi.mock('../src/models/fxRate.model.js', () => fake('FxRate'));
vi.mock('../src/models/fxQuote.model.js', () => fake('FxQuote'));
vi.mock('../src/models/ussdSession.model.js', () => fake('UssdSession'));

const { createApp } = await import('../src/app.js');
const { postJournal, closeLedgerPool, getWalletBalances } = await import('@beelapay/financial-core');
const accounts = await import('@beelapay/financial-core/src/chartOfAccounts.js');
const { cardIssuer } = await import('../src/services/cardIssuer/index.js');
const { User } = await import('../src/models/user.model.js');
const { Card } = await import('../src/models/card.model.js');
const { FamilyMember } = await import('../src/models/familyMember.model.js');
const { Merchant } = await import('../src/models/merchant.model.js');
const { Notification } = await import('../src/models/notification.model.js');
const { env } = await import('../src/config/env.js');
const { PlatformSettings } = await import('../src/models/platformSettings.model.js');
const { SavingsPlan } = await import('../src/models/savingsPlan.model.js');
const { Wallet } = await import('../src/models/wallet.model.js');
const { JobLock } = await import('../src/models/jobLock.model.js');
const { runDuePlans } = await import('../src/modules/savings/savingsPlan.service.js');
const { payDueInterest, interestFor } = await import('../src/modules/savings/savingsInterest.service.js');
const { runJobs } = await import('../src/jobs/scheduler.js');
const { monthOf, monthStart, nextMonth, nextDayOfMonth } = await import('../src/utils/months.js');

const app = createApp();
const FEE = 212500n;
afterAll(closeLedgerPool);

const api = (method, path, token) => request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`).set('Idempotency-Key', randomUUID());

async function ok(promise, status = 200) {
  const res = await promise;
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  return res.body;
}

let phones = 0;
async function customer({ fundMinor = 0n, verified = true, feePaid = true } = {}) {
  phones += 1;
  const phone = `+21192100${1000 + phones}`;
  const registered = await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'Achol Deng', residenceCountry: 'SS', password: 'a-very-strong-password' });
  const { body } = await request(app).post('/api/v1/auth/otp/verify').send({ phone, code: registered.body.devCode, purpose: 'registration' });
  const token = body.accessToken;
  const id = jwt.decode(token).sub;
  await User.findByIdAndUpdate(id, { ...(verified && { kycStatus: 'approved' }), ...(feePaid && { oneTimeFeePaymentId: '64b000000000000000000001' }) });
  await api('post', '/auth/pin', token).send({ pin: '1234' });
  const wallet = await ok(api('post', '/wallets', token).send({ currency: 'SSP' }), 201);
  await api('post', `/wallets/${wallet.id}/activate`, token);
  if (fundMinor) await fund(accounts.walletAccountCode(wallet.id, 'SSP'), fundMinor, { ownerType: 'customer', ownerId: wallet.id, walletId: wallet.id });
  return { id, token, phone, walletId: wallet.id };
}

const fund = (accountCode, amountMinorUnits, owner) =>
  postJournal({
    type: 'payment',
    idempotencyKey: `fund-${randomUUID()}`,
    correlationId: 'fund',
    legs: [
      { accountCode: accounts.suspenseBankFundingAccountCode('SSP'), currency: 'SSP', ownerType: 'internal', direction: 'debit', amountMinorUnits },
      { accountCode, currency: 'SSP', ...owner, direction: 'credit', amountMinorUnits },
    ],
  });
const balance = async (walletId) => BigInt((await getWalletBalances(walletId)).ledgerMinorUnits);
const staff = async (roles) => {
  const user = await User.create({ status: 'active', roles, phone: `+21192900${1000 + (phones += 1)}`, legalName: 'Staff', residenceCountry: 'SS', passwordHash: 'x' });
  return jwt.sign({ sub: user.id, roles }, env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
};

const order = (who, type, sourceId, currency = 'SSP') => api('post', '/cards', who.token).send({ type, sourceId, currency, pin: '1234' });
const activate = (who, card) => api('post', `/cards/${card.id}/activate`, who.token).send({ pin: '1234' });
async function activeCard(who, type, sourceId) {
  const card = await ok(order(who, type, sourceId), 201);
  return ok(activate(who, card));
}
const setLimits = (who, card, dailyLimitMinor, monthlyLimitMinor) => api('patch', `/cards/${card.id}/limits`, who.token).send({ dailyLimitMinor, monthlyLimitMinor, pin: '1234' });

/** Sends a message exactly as the issuer would. */
async function issuerEvent(card, event, { signature } = {}) {
  const { issuerCardToken } = await Card.findById(card.id);
  const body = JSON.stringify({ type: 'purchase', eventId: randomUUID(), cardToken: issuerCardToken, currency: 'SSP', merchantName: 'Juba Market', ...event });
  return request(app).post('/api/v1/webhooks/cards').set('Content-Type', 'application/json').set('X-Issuer-Signature', signature ?? cardIssuer.sign(body)).send(body);
}
const buy = async (card, amountMinor, event) => ok(issuerEvent(card, { amountMinor, ...event }));

async function family(master, member, permissions = ['view', 'initiate_transaction']) {
  const { family: created } = await ok(api('post', '/family', master.token).send({ name: 'Deng' }), 201).then((b) => ({ family: b.family || b }));
  await ok(api('post', `/wallets/${created.sharedWalletId}/activate`, master.token));
  await FamilyMember.create({ familyId: created.id, userId: member.id, role: 'attached', status: 'active', sharedWalletPermissions: permissions, limits: [], restrictedTransactionTypes: [] });
  await fund(accounts.walletAccountCode(created.sharedWalletId, 'SSP'), 1_000_000n, { ownerType: 'customer', ownerId: created.sharedWalletId, walletId: created.sharedWalletId });
  return created;
}
const business = (owner, fields) => Merchant.create({ ownerUserId: owner.id, businessName: 'Deng Trading', status: 'active', settlementCurrencies: ['SSP'], businessType: 'sole_proprietor', businessCategory: 'retail', contactPhone: '+211920000000', ...fields });

describe('Ordering and activating a card', () => {
  it('never returns or stores a full card number, and starts unusable until activated', async () => {
    const a = await customer({ fundMinor: 1_000_000n });
    const card = await ok(order(a, 'personal', a.walletId), 201);
    expect(card).toMatchObject({ type: 'personal', productName: 'Personal Card', status: 'issued', nameOnCard: 'Achol Deng' });
    expect(card.last4).toMatch(/^\d{4}$/);
    expect(JSON.stringify([card, await Card.findById(card.id)])).not.toMatch(/\d{12,}/);
    expect(card).not.toHaveProperty('issuerCardToken');

    expect(await buy(card, '1000')).toMatchObject({ decision: 'declined', reason: 'The card is not activated yet' });
    expect((await api('post', `/cards/${card.id}/activate`, a.token).send({ pin: '9999' })).status).toBe(401);
    expect((await ok(activate(a, card))).status).toBe('active');
    expect(await buy(card, '1000')).toEqual({ decision: 'approved' });
    expect(await balance(a.walletId)).toBe(999_000n);
  });

  it('needs a verified identity and the right PIN, and allows one open card per wallet', async () => {
    const unverified = await customer({ verified: false });
    expect((await ok(api('get', '/cards/products', unverified.token))).identityVerified).toBe(false);
    expect((await order(unverified, 'personal', unverified.walletId)).body.error.details.code).toBe('IDENTITY_NOT_VERIFIED');

    const a = await customer();
    expect((await api('post', '/cards', a.token).send({ type: 'personal', sourceId: a.walletId, currency: 'SSP', pin: '0000' })).status).toBe(401);
    const card = await ok(order(a, 'personal', a.walletId), 201);
    expect((await order(a, 'personal', a.walletId)).status).toBe(409);
    await ok(api('post', `/cards/${card.id}/close`, a.token).send({ reason: 'lost' }));
    await ok(order(a, 'personal', a.walletId), 201);
  });

  it("refuses someone else's wallet, business or card, and a card type that does not fit the source", async () => {
    const a = await customer();
    const b = await customer();
    const shop = await business(b);
    expect((await order(a, 'personal', b.walletId)).status).toBe(404);
    expect((await order(a, 'entrepreneurs', shop.id)).status).toBe(404);
    expect((await order(a, 'anaya', a.walletId)).status).toBe(404);
    const card = await activeCard(b, 'personal', b.walletId);
    for (const [method, path, body] of [
      ['get', 'payments'],
      ['post', 'freeze'],
      ['post', 'unfreeze'],
      ['post', 'close', { reason: 'lost' }],
      ['post', 'activate', { pin: '1234' }],
      ['patch', 'limits', { dailyLimitMinor: '1', monthlyLimitMinor: '1', pin: '1234' }],
    ]) {
      expect((await api(method, `/cards/${card.id}/${path}`, a.token).send(body)).status, path).toBe(404);
    }
  });
});

describe('Card purchases', () => {
  it('ignores a message that is not signed by the issuer', async () => {
    const a = await customer({ fundMinor: 100_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    for (const signature of ['', 'nonsense', '0'.repeat(64)]) {
      expect((await issuerEvent(card, { amountMinor: '1000' }, { signature })).status).toBe(401);
    }
    expect(await balance(a.walletId)).toBe(100_000n);
  });

  it('debits once however many times the issuer repeats the message, and repeats the same answer', async () => {
    const a = await customer({ fundMinor: 100_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    const eventId = randomUUID();
    for (let i = 0; i < 3; i += 1) expect(await buy(card, '60000', { eventId })).toEqual({ decision: 'approved' });
    expect(await balance(a.walletId)).toBe(40_000n);

    const refused = randomUUID();
    const first = await buy(card, '60000', { eventId: refused });
    expect(first).toEqual({ decision: 'declined', reason: 'There is not enough money available' });
    await fund(accounts.walletAccountCode(a.walletId, 'SSP'), 100_000n, { ownerType: 'customer', ownerId: a.walletId, walletId: a.walletId });
    expect(await buy(card, '60000', { eventId: refused })).toEqual(first);
  });

  it('cannot spend the same money twice when two purchases arrive together', async () => {
    const a = await customer({ fundMinor: 100_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    const results = await Promise.all([buy(card, '80000'), buy(card, '80000')]);
    expect(results.map((r) => r.decision).sort()).toEqual(['approved', 'declined']);
    expect(await balance(a.walletId)).toBe(20_000n);
  });

  it("keeps to the card's limits, and shows declined purchases to the holder", async () => {
    const a = await customer({ fundMinor: 1_000_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    expect((await setLimits(a, card, '200', '100')).status).toBe(400);
    await ok(setLimits(a, card, '50000', '60000'));
    expect((await buy(card, '50000')).decision).toBe('approved');
    expect((await buy(card, '5000')).reason).toMatch(/daily limit/);
    expect((await buy(card, '20000')).reason).toMatch(/monthly limit/);
    const { payments } = await ok(api('get', `/cards/${card.id}/payments`, a.token));
    expect(payments.map((p) => p.status).sort()).toEqual(['failed', 'failed', 'settled']);
    expect(payments.find((p) => p.status === 'settled')).toMatchObject({ type: 'card_purchase', memo: 'Juba Market', amountMinor: '50000', cardId: card.id });
    expect(await balance(a.walletId)).toBe(950_000n);
  });

  it('stops at once when the card is frozen or closed, or the wallet is frozen, and refuses another currency', async () => {
    const a = await customer({ fundMinor: 100_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    expect((await buy(card, '100', { currency: 'USD' })).decision).toBe('declined');
    await ok(api('post', `/cards/${card.id}/freeze`, a.token));
    expect((await buy(card, '100')).reason).toBe('The card is frozen');
    await ok(api('post', `/cards/${card.id}/unfreeze`, a.token));
    await ok(api('post', `/wallets/${a.walletId}/freeze`, a.token).send({ reason: 'lost phone' }));
    expect((await buy(card, '100')).decision).toBe('declined');
    await ok(api('post', `/wallets/${a.walletId}/unfreeze`, a.token));
    expect((await buy(card, '100')).decision).toBe('approved');
    await ok(api('post', `/cards/${card.id}/close`, a.token).send({ reason: 'stolen' }));
    expect((await buy(card, '100')).reason).toBe('The card is closed');
    expect((await api('post', `/cards/${card.id}/unfreeze`, a.token)).status).toBe(409);
  });

  it('carries the one-time fee when it is the first payment, and leaves it due after a decline', async () => {
    const a = await customer({ fundMinor: 300_000n, feePaid: false });
    const products = await ok(api('get', '/cards/products', a.token));
    expect(products.oneTimeFeeMinor.SSP).toBe('212500'); // told before ordering
    const card = await activeCard(a, 'personal', a.walletId);

    expect((await buy(card, '100000')).decision).toBe('declined'); // 100,000 + 212,500 is more than the balance
    expect((await ok(api('get', '/payments/one-time-fee?currency=SSP', a.token))).amountMinor).toBe('212500');

    const eventId = randomUUID();
    expect((await buy(card, '50000', { eventId })).decision).toBe('approved');
    expect(await balance(a.walletId)).toBe(300_000n - 50_000n - FEE);
    expect((await buy(card, '10000')).decision).toBe('approved');
    expect(await balance(a.walletId)).toBe(240_000n - FEE);

    // A refund gives back the purchase, not the fee.
    expect((await buy(card, '50000', { type: 'refund', purchaseEventId: eventId })).decision).toBe('approved');
    expect(await balance(a.walletId)).toBe(290_000n - FEE);
  });

  it('accepts part refunds, but never more than was paid or for a purchase it does not know', async () => {
    const a = await customer({ fundMinor: 100_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    const purchaseEventId = randomUUID();
    await buy(card, '50000', { eventId: purchaseEventId });
    const refund = (amountMinor, eventId = randomUUID()) => buy(card, amountMinor, { type: 'refund', purchaseEventId, eventId });
    const repeated = randomUUID();
    expect((await refund('20000', repeated)).decision).toBe('approved');
    expect((await refund('20000', repeated)).decision).toBe('approved');
    expect(await balance(a.walletId)).toBe(70_000n);
    expect((await refund('30001')).decision).toBe('declined');
    expect((await refund('30000')).decision).toBe('approved');
    expect((await buy(card, '1', { type: 'refund', purchaseEventId: randomUUID() })).decision).toBe('declined');
    expect(await balance(a.walletId)).toBe(100_000n);
  });
});

describe('Family Card', () => {
  it("spends shared money within the member's limits, and stops when they leave the family", async () => {
    const master = await customer();
    const member = await customer();
    const { sharedWalletId } = await family(master, member);
    const card = await activeCard(member, 'family', sharedWalletId);
    expect((await buy(card, '100000')).decision).toBe('approved');
    expect(await balance(sharedWalletId)).toBe(900_000n);

    const membership = await FamilyMember.findOne({ userId: member.id });
    membership.limits = [{ currency: 'SSP', dailyLimitMinor: '150000', monthlyLimitMinor: '150000' }];
    await membership.save();
    expect((await buy(card, '60000')).reason).toMatch(/limit exceeded/);

    membership.status = 'removed';
    await membership.save();
    expect((await buy(card, '1000')).decision).toBe('declined');
    expect(await balance(sharedWalletId)).toBe(900_000n);
  });

  it('is not for a member without permission to spend', async () => {
    const master = await customer();
    const member = await customer();
    const { sharedWalletId } = await family(master, member, ['view']);
    expect((await order(member, 'family', sharedWalletId)).status).toBe(403);
    const { products } = await ok(api('get', '/cards/products', member.token));
    expect(products.find((p) => p.type === 'family').sources).toEqual([]);
  });

  it("lets the master see and freeze a member's Family Card but not their Personal Card, and a member can't undo it", async () => {
    const master = await customer();
    const member = await customer();
    const { sharedWalletId } = await family(master, member);
    const card = await activeCard(member, 'family', sharedWalletId);
    const personal = await activeCard(member, 'personal', member.walletId);

    const { cards } = await ok(api('get', '/cards', master.token));
    expect(cards.map((c) => [c.id, c.isHolder])).toEqual([[card.id, false]]);
    expect((await api('post', `/cards/${personal.id}/freeze`, master.token)).status).toBe(404);

    await ok(api('post', `/cards/${card.id}/freeze`, member.token));
    await ok(api('post', `/cards/${card.id}/freeze`, master.token)); // takes over the member's own freeze
    expect((await api('post', `/cards/${card.id}/unfreeze`, member.token)).status).toBe(403);
    expect((await setLimits(master, card, '1', '1')).status).toBe(404); // the master uses the member's family limits instead
    await ok(api('post', `/cards/${card.id}/unfreeze`, master.token));
    expect((await Notification.find({ userId: member.id })).map((n) => n.type)).toContain('card_updated');
  });
});

describe('Entrepreneurs Card', () => {
  it("spends the business's balance, not the owner's wallet, and stops when the business is suspended", async () => {
    const owner = await customer({ fundMinor: 500_000n });
    const shop = await business(owner);
    const account = accounts.merchantSettlementAccountCode(shop.id, 'SSP');
    const card = await activeCard(owner, 'entrepreneurs', shop.id);
    expect(card.businessName).toBe('Deng Trading');
    expect((await buy(card, '1000')).reason).toMatch(/not enough money/);

    await fund(account, 100_000n, { ownerType: 'merchant', ownerId: shop.id });
    const results = await Promise.all([buy(card, '70000'), buy(card, '70000')]);
    expect(results.map((r) => r.decision).sort()).toEqual(['approved', 'declined']);
    expect((await ok(api('get', `/merchants/${shop.id}/balance?currency=SSP`, owner.token))).ledgerMinor).toBe('30000');
    expect(await balance(owner.walletId)).toBe(500_000n);

    await Merchant.findByIdAndUpdate(shop.id, { status: 'suspended' });
    expect((await buy(card, '100')).reason).toMatch(/not active/);
    expect((await order(owner, 'entrepreneurs', shop.id)).status).toBe(409);
  });
});

describe("A child's savings and the Anaya Card", () => {
  const open = (who, fields) => ok(api('post', '/savings', who.token).send({ childName: 'Anaya', goalName: 'School', currency: 'SSP', ...fields }), 201);
  const move = (who, id, way, amountMinor, extra) => api('post', `/savings/${id}/${way}`, who.token).send({ amountMinor, pin: '1234', ...extra });

  it("moves money in from a wallet and back out to the adult's own wallet, without a fee", async () => {
    const parent = await customer({ fundMinor: 500_000n, feePaid: false });
    const savings = await open(parent, { targetMinor: '1000000', targetDate: '2036-01-01' });
    expect(savings).toMatchObject({ childName: 'Anaya', goalName: 'School', savedMinor: '0', targetMinor: '1000000' });
    expect((await ok(move(parent, savings.id, 'deposits', '300000', { sourceWalletId: parent.walletId }), 201)).savedMinor).toBe('300000');
    expect((await ok(move(parent, savings.id, 'withdrawals', '100000'), 201)).savedMinor).toBe('200000');
    expect(await balance(parent.walletId)).toBe(300_000n);
    expect((await move(parent, savings.id, 'withdrawals', '200001')).status).toBe(400);
    expect((await ok(api('patch', `/savings/${savings.id}`, parent.token).send({ goalName: 'University' }))).goalName).toBe('University');
  });

  it("can't be paid out to anyone else, seen by anyone else, or mistaken for a normal wallet", async () => {
    const parent = await customer({ fundMinor: 500_000n });
    const other = await customer();
    const savings = await open(parent);
    await ok(move(parent, savings.id, 'deposits', '300000', { sourceWalletId: parent.walletId }), 201);

    const transfer = await api('post', `/wallets/${savings.id}/transfers`, parent.token).send({ destinationWalletId: other.walletId, amountMinor: '1000', pin: '1234' });
    expect(transfer.status).toBe(409);
    const payment = await api('post', '/payments', parent.token).send({ type: 'p2p_transfer', sourceWalletId: savings.id, destinationWalletId: other.walletId, amountMinor: '1000', currency: 'SSP' });
    expect(payment.status).toBe(409);
    expect((await move(other, savings.id, 'withdrawals', '1000')).status).toBe(404);
    expect((await api('get', `/wallets/${savings.id}`, other.token)).status).toBe(403);
    expect((await ok(api('get', '/savings', other.token))).savings).toEqual([]);
    expect((await ok(api('get', '/wallets', parent.token))).wallets.map((w) => w.id)).toEqual([parent.walletId]);
  });

  it('keeps the card from spending until the adult sets an allowance', async () => {
    const parent = await customer({ fundMinor: 500_000n });
    const savings = await open(parent);
    await ok(move(parent, savings.id, 'deposits', '300000', { sourceWalletId: parent.walletId }), 201);
    const card = await activeCard(parent, 'anaya', savings.id);
    expect(card).toMatchObject({ nameOnCard: 'Anaya', dailyLimitMinor: '0', monthlyLimitMinor: '0' });
    expect((await ok(api('get', '/savings', parent.token))).savings[0].cardId).toBe(card.id);

    expect((await buy(card, '100')).decision).toBe('declined');
    await ok(setLimits(parent, card, '10000', '20000'));
    expect((await buy(card, '10000')).decision).toBe('approved');
    expect((await buy(card, '10000')).decision).toBe('declined');
    expect(await balance(savings.id)).toBe(290_000n);
  });
});

describe('Staff', () => {
  it('can freeze a lost card, which the holder cannot undo', async () => {
    const a = await customer();
    const card = await activeCard(a, 'personal', a.walletId);
    const support = await staff(['support']);
    expect((await api('post', `/admin/cards/${card.id}/status`, a.token).send({ action: 'freeze' })).status).toBe(403);
    expect((await ok(api('post', `/admin/cards/${card.id}/status`, support).send({ action: 'freeze' }))).frozenBy).toBe('admin');
    expect((await api('post', `/cards/${card.id}/unfreeze`, a.token)).status).toBe(403);
    expect((await ok(api('get', '/admin/cards?type=personal&status=frozen', support))).cards.map((c) => c.id)).toEqual([card.id]);
    expect((await ok(api('post', `/admin/cards/${card.id}/status`, support).send({ action: 'unfreeze' }))).status).toBe('active');
  });

  it('can make a test purchase in the sandbox only', async () => {
    const a = await customer({ fundMinor: 10_000n });
    const card = await activeCard(a, 'personal', a.walletId);
    const finance = await staff(['finance_operator']);
    const test = (token) => api('post', `/admin/cards/${card.id}/test-purchase`, token).send({ amountMinor: '4000', merchantName: 'Test shop' });
    expect((await test(await staff(['support']))).status).toBe(403);
    expect(await ok(test(finance))).toEqual({ decision: 'approved' });
    expect(await balance(a.walletId)).toBe(6_000n);
    env.NODE_ENV = 'production';
    try {
      expect((await test(finance)).status).toBe(403);
    } finally {
      env.NODE_ENV = 'test';
    }
  });
});

describe('Freezing a card from *247#', () => {
  it('freezes the chosen card', async () => {
    const a = await customer();
    const card = await activeCard(a, 'personal', a.walletId);
    const sessionId = randomUUID();
    const say = async (input) => (await ok(request(app).post('/api/v1/ussd/session').send({ sessionId, phoneNumber: a.phone, input }))).screen;
    await say('');
    expect(await say('1234')).toContain('8. Freeze card');
    expect(await say('8')).toContain(`1. Personal Card ${card.last4}`);
    expect(await say('9')).toMatch(/^CON Invalid option/);
    expect(await say('1')).toContain('is frozen');
    expect((await Card.findById(card.id)).status).toBe('frozen');
  });
});

const setSettings = async (changes) => ok(api('patch', '/admin/settings', await staff(['finance_operator'])).send(changes));
const openSavings = async (parent, depositMinor) => {
  const savings = await ok(api('post', '/savings', parent.token).send({ childName: 'Anaya', goalName: 'School', currency: 'SSP' }), 201);
  if (depositMinor) await ok(api('post', `/savings/${savings.id}/deposits`, parent.token).send({ sourceWalletId: parent.walletId, amountMinor: depositMinor, pin: '1234' }), 201);
  return savings;
};
const getSavings = async (parent) => (await ok(api('get', '/savings', parent.token))).savings[0];
const messages = async (who, type) => (await Notification.find({ userId: who.id, type })).map((n) => n.body);

describe('The price of a card', () => {
  const PRICE = '708333';
  const buyCard = (who, type, sourceId, priceMinor = PRICE) => api('post', '/cards', who.token).send({ type, sourceId, currency: 'SSP', priceMinor, pin: '1234' });
  beforeAll(() => setSettings({ cardPriceMinor: { SSP: PRICE } }));
  afterAll(() => PlatformSettings.deleteMany());

  it("is shown first, taken once from the customer's own wallet, and appears in its history", async () => {
    const a = await customer({ fundMinor: 1_000_000n, feePaid: false });
    expect((await ok(api('get', '/cards/products', a.token))).priceMinor).toEqual({ SSP: PRICE, USD: '0' });
    const card = await ok(buyCard(a, 'personal', a.walletId), 201);
    expect(card.priceMinor).toBe(PRICE);
    expect(await balance(a.walletId)).toBe(291_667n);
    await ok(activate(a, card));
    expect((await buyCard(a, 'personal', a.walletId)).status).toBe(409);
    expect(await balance(a.walletId)).toBe(291_667n);
    const { entries } = await ok(api('get', `/wallets/${a.walletId}/transactions`, a.token));
    expect(entries[0]).toMatchObject({ transactionType: 'fee', amountMinor: PRICE, description: `Personal Card ending ${card.last4}` });
    expect((await User.findById(a.id)).oneTimeFeePaymentId ?? null).toBeNull(); // buying a card is not a first payment
  });

  it('must match what the customer was shown', async () => {
    const a = await customer({ fundMinor: 1_000_000n });
    for (const shown of ['0', '500000', undefined]) {
      const res = await api('post', '/cards', a.token).send({ type: 'personal', sourceId: a.walletId, currency: 'SSP', priceMinor: shown, pin: '1234' });
      expect(res.status).toBe(409);
      expect(res.body.error.details).toEqual({ code: 'CARD_PRICE_CHANGED', priceMinor: PRICE });
    }
    expect(await balance(a.walletId)).toBe(1_000_000n);
  });

  it('leaves no card behind when there is not enough money', async () => {
    const a = await customer({ fundMinor: 708_332n });
    expect((await buyCard(a, 'personal', a.walletId)).body.error.details.code).toBe('NOT_ENOUGH_FOR_CARD_PRICE');
    expect((await ok(api('get', '/cards', a.token))).cards).toEqual([]);
    expect(await balance(a.walletId)).toBe(708_332n);
  });

  it("never comes out of a child's savings or the family wallet, and a business pays from its balance", async () => {
    const parent = await customer({ fundMinor: 2_000_000n });
    const savings = await openSavings(parent, '800000');
    await ok(buyCard(parent, 'anaya', savings.id), 201);
    expect(await balance(savings.id)).toBe(800_000n);
    expect(await balance(parent.walletId)).toBe(491_667n);

    const master = await customer();
    const member = await customer({ fundMinor: 800_000n });
    const { sharedWalletId } = await family(master, member);
    await ok(buyCard(member, 'family', sharedWalletId), 201);
    expect(await balance(sharedWalletId)).toBe(1_000_000n);
    expect(await balance(member.walletId)).toBe(91_667n);

    const owner = await customer({ fundMinor: 800_000n });
    const shop = await business(owner);
    expect((await buyCard(owner, 'entrepreneurs', shop.id)).status).toBe(409);
    await fund(accounts.merchantSettlementAccountCode(shop.id, 'SSP'), 800_000n, { ownerType: 'merchant', ownerId: shop.id });
    await ok(buyCard(owner, 'entrepreneurs', shop.id), 201);
    expect(await balance(owner.walletId)).toBe(800_000n);
  });

  it('is settled on activation if the order was cut short before paying', async () => {
    const a = await customer({ fundMinor: 1_000_000n });
    const unpaid = await Card.create({
      type: 'personal', holderUserId: a.id, sourceId: a.walletId, currency: 'SSP', nameOnCard: 'Achol Deng', last4: '0000', expiryMonth: 1, expiryYear: 2031, //
      issuerCardToken: randomUUID(), status: 'issued', open: true, priceMinor: PRICE, dailyLimitMinor: '1', monthlyLimitMinor: '1',
    });
    await ok(activate(a, unpaid));
    expect(await balance(a.walletId)).toBe(291_667n);
  });
});

describe("Interest on a child's savings", () => {
  afterAll(() => PlatformSettings.deleteMany());
  const month = monthOf(new Date());
  const firstOf = (m, hours = 2) => new Date(monthStart(m).getTime() + hours * 3_600_000);
  const YEAR = monthStart(month).getUTCFullYear();
  const daysInYear = (Date.UTC(YEAR + 1, 0, 1) - Date.UTC(YEAR, 0, 1)) / 86_400_000;

  it('is worked out exactly on the end-of-day balances, rounding down', () => {
    expect(interestFor(Array(365).fill(1_000_000n), 300, 365)).toBe(30_000n);
    expect(interestFor([...Array(15).fill(0n), ...Array(16).fill(1_000_000n)], 300, 365)).toBe(1_315n); // 1315.07
    expect(interestFor([100n], 300, 365)).toBe(0n);
    expect(interestFor([-5_000_000n, 1_000_000n], 300, 365)).toBe(82n);
  });

  it('is paid once after the month ends, however often the job runs, and tells the customer', async () => {
    const parent = await customer({ fundMinor: 5_000_000n });
    const savings = await openSavings(parent, '4000000');
    expect(savings).toMatchObject({ interestBps: 300, interestMinor: '0' });
    await payDueInterest(firstOf(nextMonth(month), 0.5)); // too early
    expect(await balance(savings.id)).toBe(4_000_000n);

    const days = Math.round((monthStart(nextMonth(month)) - monthStart(month)) / 86_400_000) - new Date().getUTCDate() + 1;
    const expected = (4_000_000n * BigInt(days) * 300n) / (10_000n * BigInt(daysInYear));
    await Promise.all([payDueInterest(firstOf(nextMonth(month))), payDueInterest(firstOf(nextMonth(month)))]);
    await payDueInterest(firstOf(nextMonth(month), 50));
    expect(await balance(savings.id)).toBe(4_000_000n + expected);
    expect(await getSavings(parent)).toMatchObject({ interestMinor: expected.toString(), savedMinor: (4_000_000n + expected).toString() });
    expect(await messages(parent, 'savings_interest')).toHaveLength(1);
    const { entries } = await ok(api('get', `/wallets/${savings.id}/transactions`, parent.token));
    expect(entries[0]).toMatchObject({ transactionType: 'interest', direction: 'credit' });
    expect(entries[0].description).toMatch(/^Interest for \w+ \d{4}$/);
  });

  it('catches up on every month missed, once each', async () => {
    const parent = await customer({ fundMinor: 5_000_000n });
    const savings = await openSavings(parent, '4000000');
    const later = nextMonth(nextMonth(nextMonth(month)));
    await payDueInterest(firstOf(later));
    await payDueInterest(firstOf(later));
    expect(await messages(parent, 'savings_interest')).toHaveLength(3);
    expect((await Wallet.findById(savings.id)).interestPaidThrough).toBe(nextMonth(nextMonth(month)));
  });

  it('changes only from next month when staff change the rate, and pays nothing at 0%', async () => {
    expect(await setSettings({ savingsInterestBps: { SSP: 0 } })).toMatchObject({ savingsInterestBps: { SSP: 300 }, nextMonthSavingsInterestBps: { SSP: 0, USD: 300 } });
    const parent = await customer({ fundMinor: 5_000_000n });
    await openSavings(parent, '4000000');
    await payDueInterest(firstOf(nextMonth(nextMonth(month))));
    expect(await messages(parent, 'savings_interest')).toHaveLength(1);
  });
});

describe('Automatic saving', () => {
  const setPlan = (who, id, fields) => api('put', `/savings/${id}/automatic`, who.token).send({ sourceWalletId: who.walletId, amountMinor: '50000', dayOfMonth: 5, pin: '1234', ...fields });
  const on = (day) => new Date(`${day}T03:00:00Z`);

  it('finds the next day of the month, using the last day of a short month', () => {
    expect(nextDayOfMonth('2027-01-04', 5)).toBe('2027-01-05');
    expect(nextDayOfMonth('2027-01-05', 5)).toBe('2027-02-05'); // never the same day
    expect(nextDayOfMonth('2027-01-31', 31)).toBe('2027-02-28');
    expect(nextDayOfMonth('2028-02-01', 30)).toBe('2028-02-29');
    expect(nextDayOfMonth('2027-02-28', 31)).toBe('2027-03-31');
    expect(nextDayOfMonth('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('adds the amount once on each due day, with no fee, until it is stopped', async () => {
    const parent = await customer({ fundMinor: 200_000n, feePaid: false });
    const savings = await openSavings(parent);
    const { automatic } = await ok(setPlan(parent, savings.id));
    expect(automatic).toMatchObject({ amountMinor: '50000', dayOfMonth: 5, sourceWalletId: parent.walletId, lastProblem: null });
    expect(automatic.nextRunOn > new Date().toISOString().slice(0, 10)).toBe(true);

    await runDuePlans();
    expect(await balance(savings.id)).toBe(0n);
    await runDuePlans(on(automatic.nextRunOn));
    await runDuePlans(on(automatic.nextRunOn));
    expect(await balance(savings.id)).toBe(50_000n);
    expect(await balance(parent.walletId)).toBe(150_000n);
    expect(await messages(parent, 'automatic_saving')).toEqual(['500.00 SSP was added to Anaya – School.']);

    const { nextRunOn } = (await getSavings(parent)).automatic;
    expect(nextRunOn).toBe(nextDayOfMonth(automatic.nextRunOn, 5));
    expect((await ok(api('delete', `/savings/${savings.id}/automatic`, parent.token))).automatic).toBeNull();
    await runDuePlans(on(nextRunOn));
    expect(await balance(savings.id)).toBe(50_000n);
  });

  it('is not repeated if the server stopped after moving the money but before noting it', async () => {
    const parent = await customer({ fundMinor: 60_000n });
    const savings = await openSavings(parent);
    const { automatic } = await ok(setPlan(parent, savings.id));
    await runDuePlans(on(automatic.nextRunOn));
    const plan = await SavingsPlan.findOne({ savingsWalletId: savings.id });
    await SavingsPlan.findOneAndUpdate({ _id: plan.id }, { $set: { nextRunOn: automatic.nextRunOn } });
    await runDuePlans(on(automatic.nextRunOn));
    expect(await balance(savings.id)).toBe(50_000n);
    expect((await getSavings(parent)).automatic.lastProblem).toBeNull();
  });

  it('skips a month without enough money, creates no debt, and says so', async () => {
    const parent = await customer({ fundMinor: 49_999n });
    const savings = await openSavings(parent);
    const { automatic } = await ok(setPlan(parent, savings.id));
    await runDuePlans(on(automatic.nextRunOn));
    expect(await balance(parent.walletId)).toBe(49_999n);
    expect((await getSavings(parent)).automatic).toMatchObject({ lastRunOn: automatic.nextRunOn, lastProblem: 'There was not enough money in your wallet' });
    expect((await messages(parent, 'automatic_saving_missed'))[0]).toMatch(/^500\.00 SSP was not added to Anaya – School\. There was not enough/);
  });

  it('does not run for a suspended customer or a frozen wallet', async () => {
    const parent = await customer({ fundMinor: 100_000n });
    const savings = await openSavings(parent);
    const { automatic } = await ok(setPlan(parent, savings.id));
    await User.findByIdAndUpdate(parent.id, { status: 'suspended' });
    await runDuePlans(on(automatic.nextRunOn));
    await User.findByIdAndUpdate(parent.id, { status: 'active' });
    await Wallet.findByIdAndUpdate(parent.walletId, { status: 'frozen' });
    await runDuePlans(on(nextDayOfMonth(automatic.nextRunOn, 5)));
    expect(await balance(parent.walletId)).toBe(100_000n);
    expect(await messages(parent, 'automatic_saving_missed')).toHaveLength(2);
  });

  it("needs the PIN and the adult's own wallet", async () => {
    const parent = await customer({ fundMinor: 100_000n });
    const other = await customer({ fundMinor: 100_000n });
    const savings = await openSavings(parent);
    expect((await setPlan(parent, savings.id, { pin: '9999' })).status).toBe(401);
    expect((await setPlan(parent, savings.id, { sourceWalletId: other.walletId })).status).toBe(404);
    expect((await setPlan(other, savings.id)).status).toBe(404);
    expect((await setPlan(parent, savings.id, { amountMinor: '5000001' })).body.error.message).toMatch(/more than your wallet can send in a day/);
    expect((await setPlan(parent, savings.id, { dayOfMonth: 32 })).status).toBe(400);
    const second = await openSavings(parent);
    expect((await setPlan(parent, savings.id, { sourceWalletId: second.id })).status).toBe(404);
    expect((await getSavings(parent)).automatic).toBeNull();
    // A normal transfer can't claim to be an automatic one to avoid the PIN.
    const sneaky = await api('post', `/wallets/${parent.walletId}/transfers`, parent.token).send({ destinationWalletId: savings.id, amountMinor: '1000', pin: '9999', standingInstruction: true });
    expect(sneaky.status).toBe(401);
  });

  it('runs on one server at a time, and frees the job if that server stops', async () => {
    const now = new Date();
    expect(await runJobs(now)).toBe(true);
    const lock = await JobLock.findOne({ name: 'savings' });
    lock.lockedUntil = new Date(now.getTime() + 60_000);
    lock.holder = 'another server';
    await lock.save();
    expect(await runJobs(now)).toBe(false);
    expect(await runJobs(new Date(now.getTime() + 61_000))).toBe(true);
  });
});

describe('Settings staff can change', () => {
  afterAll(() => PlatformSettings.deleteMany());
  const save = (token, changes) => api('patch', '/admin/settings', token).send(changes);

  it('are limited to finance staff and checked for slips', async () => {
    const finance = await staff(['finance_operator']);
    const a = await customer();
    expect((await save(a.token, { cardPriceMinor: { SSP: '1' } })).status).toBe(403);
    expect((await save(await staff(['support']), { cardPriceMinor: { SSP: '1' } })).status).toBe(403);
    for (const bad of [{ cardPriceMinor: { SSP: '-1' } }, { cardPriceMinor: { EUR: '1' } }, { savingsInterestBps: { SSP: 2001 } }, { banks: [] }, { banks: [{ code: 'A1', name: 'One' }, { code: 'A1', name: 'Two' }] }]) {
      expect((await save(finance, bad)).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('decide which banks money can be sent to', async () => {
    const finance = await staff(['finance_operator']);
    const a = await customer({ fundMinor: 100_000n });
    const saveBank = (bankCode) => api('post', '/beneficiaries', a.token).send({ type: 'bank_ssipss', label: 'Mine', accountRef: '00112233', bankCode, currency: 'SSP' });
    expect((await ok(api('get', '/admin/settings', finance))).banksAreSamples).toBe(true);
    expect((await saveBank('NOSUCH')).body.error.details.code).toBe('BANK_NOT_AVAILABLE');
    const saved = await ok(saveBank('KCB'), 201);
    expect(saved.bankName).toBe('KCB Bank South Sudan');

    expect((await ok(save(finance, { banks: [{ code: 'KCB', name: 'KCB', active: false }, { code: 'NEW1', name: 'New Bank' }] }))).banksAreSamples).toBe(false);
    expect((await ok(api('get', '/beneficiaries/banks', a.token))).banks).toEqual([{ code: 'NEW1', name: 'New Bank' }]);
    const payout = await api('post', '/payments', a.token).send({ type: 'external_payout', sourceWalletId: a.walletId, beneficiaryId: saved.id, amountMinor: '1000', currency: 'SSP' });
    expect(payout.body.error.details.code).toBe('BANK_NOT_AVAILABLE');
  });
});
