// The client's customer pricing: a one-time fee on the first successful
// payment, then no Beelapay fee. Runs against the real Postgres ledger and
// the in-memory Mongoose fakes, like payments.test.js.
import { randomUUID } from 'node:crypto';
import { describe, it, expect, afterAll, vi } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
  process.env.ONE_TIME_FEE_MINOR_SSP = '212500';
  process.env.FX_FEE_MINOR_SSP = '0';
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
const { postJournal, closeLedgerPool, getWalletBalances, getTransactionWithEntries } = await import('@beelapay/financial-core');
const accounts = await import('@beelapay/financial-core/src/chartOfAccounts.js');
const paymentService = await import('../src/modules/payments/payment.service.js');
const { Merchant } = await import('../src/models/merchant.model.js');
const { MerchantPaymentRequest } = await import('../src/models/merchantPaymentRequest.model.js');
const { ProviderConfig } = await import('../src/models/providerConfig.model.js');
const setProviderMode = (mode) => ProviderConfig.create({ provider: 'bank_ssipss', mode, delayMs: 10 });
const app = createApp();
const FEE = 212500n;
const adminCtx = { actor: { sub: 'admin-1', roles: ['administrator'] }, correlationId: 'admin-test' };

afterAll(closeLedgerPool);

const api = (method, path, token) => request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);

let phones = 0;
async function customer(fundMinor = 0n) {
  phones += 1;
  const phone = `+21192000${1000 + phones}`;
  const registered = await request(app).post('/api/v1/auth/register').send({ phone, legalName: 'Fee Test', residenceCountry: 'SS', password: 'a-very-strong-password' });
  const { body } = await request(app).post('/api/v1/auth/otp/verify').send({ phone, code: registered.body.devCode, purpose: 'registration' });
  const token = body.accessToken;
  await api('post', '/auth/pin', token).send({ pin: '1234' });
  const wallet = (await api('post', '/wallets', token).send({ currency: 'SSP' })).body;
  await api('post', `/wallets/${wallet.id}/activate`, token);
  if (fundMinor) await fund(wallet.id, fundMinor);
  return { token, phone, walletId: wallet.id };
}

const fund = (walletId, amountMinorUnits, currency = 'SSP') =>
  postJournal({
    type: 'payment',
    idempotencyKey: `fund-${randomUUID()}`,
    correlationId: 'fund',
    legs: [
      { accountCode: accounts.suspenseBankFundingAccountCode(currency), currency, ownerType: 'internal', direction: 'debit', amountMinorUnits },
      { accountCode: accounts.walletAccountCode(walletId, currency), currency, ownerType: 'customer', ownerId: walletId, walletId, direction: 'credit', amountMinorUnits },
    ],
  });

async function balance(walletId) {
  return BigInt((await getWalletBalances(walletId)).ledgerMinorUnits);
}

async function start(from, input) {
  const res = await api('post', '/payments', from.token).set('Idempotency-Key', randomUUID()).send({ sourceWalletId: from.walletId, currency: 'SSP', ...input });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}
const confirm = (from, id) => api('post', `/payments/${id}/confirm`, from.token).send({ pin: '1234' });
const p2p = (to, amountMinor) => ({ type: 'p2p_transfer', destinationWalletId: to.walletId, amountMinor });
async function pay(from, input) {
  const res = await confirm(from, (await start(from, input)).id);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
}
const nextFee = async (who) => (await api('get', '/payments/one-time-fee?currency=SSP', who.token)).body.amountMinor;

describe('One-time fee', () => {
  it('is shown before the PIN, added on top of the first payment only, and booked as revenue', async () => {
    const a = await customer(1_000_000n);
    const b = await customer();
    expect(await nextFee(a)).toBe('212500');

    const started = await start(a, p2p(b, '100000'));
    expect(started).toMatchObject({ amountMinor: '100000', oneTimeFeeMinor: '212500', totalMinor: '312500' });
    const first = (await confirm(a, started.id)).body;
    expect(first.status).toBe('settled');
    expect(await balance(b.walletId)).toBe(100_000n); // the recipient gets the full amount
    expect(await balance(a.walletId)).toBe(1_000_000n - 100_000n - FEE);

    const { journalEntries } = await getTransactionWithEntries(first.ledgerTransactionId);
    expect(journalEntries.map((e) => `${e.direction} ${e.amount_minor_units}`).sort()).toEqual(['credit 100000', 'credit 212500', 'debit 312500']);

    expect(await nextFee(a)).toBe('0');
    expect(await pay(a, p2p(b, '100000'))).toMatchObject({ oneTimeFeeMinor: '0', totalMinor: '100000' });
    expect(await balance(a.walletId)).toBe(800_000n - FEE);
    // The recipient's own first payment is still to come.
    expect(await nextFee(b)).toBe('212500');
  });

  it('is charged once when two payments are confirmed at the same time', async () => {
    const a = await customer(1_000_000n);
    const b = await customer();
    const both = [await start(a, p2p(b, '10000')), await start(a, p2p(b, '20000'))];
    expect(both.map((p) => p.oneTimeFeeMinor)).toEqual(['212500', '212500']);
    const done = await Promise.all(both.map((p) => confirm(a, p.id)));
    expect(done.map((r) => r.body.oneTimeFeeMinor).sort()).toEqual(['0', '212500']);
    expect(await balance(a.walletId)).toBe(1_000_000n - 30_000n - FEE);
  });

  it('stays due when the payment fails for lack of funds', async () => {
    const a = await customer(100_000n); // enough for the amount, not for the fee
    const b = await customer();
    const started = await start(a, p2p(b, '100000'));
    expect((await confirm(a, started.id)).status).toBe(400);
    expect(await balance(a.walletId)).toBe(100_000n);
    expect(await nextFee(a)).toBe('212500');
  });

  it('does not apply to money moved into the customer’s own family wallet', async () => {
    const a = await customer(100_000n);
    const family = (await api('post', '/family', a.token).send({ name: 'Family' })).body;
    await api('post', `/wallets/${family.sharedWalletId}/activate`, a.token);
    const moved = await pay(a, { type: 'wallet_transfer', destinationWalletId: family.sharedWalletId, amountMinor: '40000' });
    expect(moved.oneTimeFeeMinor).toBe('0');
    expect(await nextFee(a)).toBe('212500');
  });

  it('cannot be avoided through the direct wallet transfer', async () => {
    const a = await customer(1_000_000n);
    const b = await customer();
    const direct = () =>
      api('post', `/wallets/${a.walletId}/transfers`, a.token).set('Idempotency-Key', randomUUID()).send({ destinationWalletId: b.walletId, amountMinor: '10000', pin: '1234' });
    const refused = await direct();
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toMatch(/one-time fee/);
    await pay(a, p2p(b, '10000'));
    expect((await direct()).status).toBeLessThan(300);
  });

  it('comes back with a reversal and is due again, but is kept on a refund', async () => {
    const a = await customer(1_000_000n);
    const b = await customer();
    const reversed = await pay(a, p2p(b, '100000'));
    await paymentService.adminReversePayment(reversed.id, { reason: 'test' }, adminCtx);
    expect(await balance(a.walletId)).toBe(1_000_000n);
    expect(await nextFee(a)).toBe('212500');

    const refunded = await pay(a, p2p(b, '100000'));
    await paymentService.adminRefundPayment(refunded.id, { reason: 'test' }, adminCtx);
    expect(await balance(a.walletId)).toBe(1_000_000n - FEE);
    expect(await balance(b.walletId)).toBe(0n); // the recipient returns exactly what they received
    expect(await nextFee(a)).toBe('0');
  });

  it('leaves the shop’s price and settlement alone', async () => {
    const a = await customer(1_000_000n);
    const merchant = await Merchant.create({ ownerUserId: 'owner', businessName: 'Shop', status: 'active', settlementCurrencies: ['SSP'], discountRateBps: null });
    const bill = await MerchantPaymentRequest.create({ merchantId: merchant.id, reference: 'BPQ-TEST', currency: 'SSP', amountMinor: '100000', status: 'active', expiresAt: new Date(Date.now() + 60000), paymentId: null });
    const paid = await pay(a, { type: 'merchant_payment', merchantPaymentRequestId: bill.id });
    expect(paid).toMatchObject({ amountMinor: '100000', feeMinor: '1500', totalMinor: '312500' });
    const { journalEntries } = await getTransactionWithEntries(paid.ledgerTransactionId);
    expect(journalEntries.map((e) => `${e.direction} ${e.amount_minor_units}`).sort()).toEqual(['credit 1500', 'credit 212500', 'credit 98500', 'debit 312500']);
  });

  it('is held with a bank payout, then charged on success or released on failure', async () => {
    const a = await customer(1_000_000n);
    const saved = await api('post', '/beneficiaries', a.token).send({ type: 'bank_ssipss', label: 'My bank', currency: 'SSP', accountRef: '001234567890', bankCode: 'KCB' });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    const payout = { type: 'external_payout', beneficiaryId: saved.body.id, amountMinor: '100000' };
    const finished = async (id) => {
      await vi.waitFor(async () => expect((await api('get', `/payments/${id}`, a.token)).body.status).not.toBe('processing'), { timeout: 3000 });
      return (await api('get', `/payments/${id}`, a.token)).body;
    };

    await setProviderMode('failure');
    const failed = await finished((await pay(a, payout)).id);
    expect(failed.status).toBe('failed');
    expect(await balance(a.walletId)).toBe(1_000_000n);
    expect(await nextFee(a)).toBe('212500');

    await ProviderConfig.deleteMany();
    await setProviderMode('success');
    const paid = await finished((await pay(a, payout)).id);
    expect(paid).toMatchObject({ status: 'settled', feeMinor: '0', oneTimeFeeMinor: '212500' });
    expect(await balance(a.walletId)).toBe(1_000_000n - 100_000n - FEE);
    expect(BigInt((await getWalletBalances(a.walletId)).heldMinorUnits)).toBe(0n);
  });

  it('is on the *247# confirm screen before the PIN', async () => {
    const a = await customer(1_000_000n);
    const b = await customer();
    const sessionId = randomUUID();
    const dial = async (input) => (await request(app).post('/api/v1/ussd/session').send({ sessionId, phoneNumber: a.phone, input })).body.screen;
    let screen;
    for (const input of ['', '1234', '4', '2', b.phone, '100']) screen = await dial(input);
    expect(screen).toBe('CON Confirm: send 100 SSP + 2125.00 SSP one-time fee. Enter your PIN to confirm, or 0 to cancel:');
    expect(await dial('1234')).toMatch(/successful/);
    expect(await balance(a.walletId)).toBe(1_000_000n - 10_000n - FEE);
  });
});

describe('Currency exchange with no flat fee', () => {
  it('converts without posting an empty fee entry', async () => {
    const a = await customer(1_000_000n);
    const usd = (await api('post', '/wallets', a.token).send({ currency: 'USD' })).body;
    await api('post', `/wallets/${usd.id}/activate`, a.token);
    const quote = await api('post', '/fx/quotes', a.token).send({ sourceCurrency: 'SSP', targetCurrency: 'USD', sourceAmountMinor: '1000000' });
    expect(quote.body.feeMinor).toBe('0');
    const converted = await api('post', `/fx/quotes/${quote.body.id}/convert`, a.token)
      .set('Idempotency-Key', randomUUID())
      .send({ sourceWalletId: a.walletId, targetWalletId: usd.id });
    expect(converted.status, JSON.stringify(converted.body)).toBeLessThan(300);
    expect(await balance(a.walletId)).toBe(0n);
  });
});
