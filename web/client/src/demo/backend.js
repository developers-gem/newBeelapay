/**
 * A stand-in for the API that runs inside the browser. It answers the same
 * addresses with the same shapes as web/api, from the made-up data in data.js,
 * and forgets every change when the page is loaded again.
 */
import { AxiosError } from 'axios';
import * as data from './data.js';

const { ME, SUPER, SHOP, ago, ahead, balances, makePayment } = data;
const clone = (value) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));
const now = () => new Date().toISOString();
let counter = 1;
const newId = (prefix) => `${prefix}-${500 + (counter += 1)}`;

class Refused extends Error {
  constructor(status, message, code) {
    super(message);
    Object.assign(this, { status, code });
  }
}
const refuse = (status, message, code) => {
  throw new Refused(status, message, code);
};
const find = (list, id, what = 'That') => list.find((x) => x.id === id) || refuse(404, `${what} was not found`);
const everyone = () => [...data.staff, ...data.customers];
const byId = (id) => everyone().find((p) => p.id === id);
const nameOf = (id) => byId(id)?.legalName;
const filterBy = (list, params, keys) => list.filter((x) => keys.every((k) => !params?.[k] || x[k] === params[k]));
const checkPin = (pin) => pin === '0000' && refuse(401, 'That PIN is not right. Any other four digits work in the demo.', 'INCORRECT_PIN');

/** Takes money out of a wallet, or refuses, and keeps the payment in the history. */
function spend(walletId, amountMinor, fields) {
  const wallet = find(data.wallets, walletId, 'Wallet');
  const total = Number(amountMinor) + Number(fields.providerChargeMinor || 0);
  if (wallet.status === 'frozen') refuse(409, 'This wallet is frozen. Unfreeze it first.');
  if (balances[walletId] < total) refuse(409, 'There is not enough money in this wallet.', 'INSUFFICIENT_FUNDS');
  balances[walletId] -= total;
  const payment = makePayment({ sourceWalletId: walletId, currency: wallet.currency, amountMinor, ...fields });
  data.payments.unshift(payment);
  data.addEvent(ME, 'payment.settled', { entityType: 'Payment', entityId: payment.id, after: { amountMinor: payment.amountMinor, currency: payment.currency } });
  data.notifications.unshift({ id: newId('n'), type: 'payment', title: 'Payment sent', body: fields.memo || 'Your payment has arrived.', paymentId: payment.id, readAt: null, createdAt: now() });
  return payment;
}

const drafts = new Map(); // payments waiting for a PIN
const quotes = new Map();
const codes = { devCode: '247247', otpSent: true };
const session = (user) => ({ accessToken: `demo.${user.id}`, refreshToken: `demo.${user.id}`, profile: user });
const devices = [
  { id: 'd1', name: 'This browser', platform: 'web', status: 'active', lastSeenAt: now(), createdAt: ago(40) },
  { id: 'd2', name: 'Nyandeng’s phone', platform: 'android', status: 'active', lastSeenAt: ago(0, 1), createdAt: ago(86) },
];
let consents = ['kyc_data_processing', 'credit_data_sharing', 'marketing_communications', 'open_finance_partner_sharing'].map((type, i) => ({ type, granted: i < 2, grantedAt: ago(80) }));
const documents = [
  { id: 'doc1', docType: 'national_id', originalFilename: 'national-id-front.jpg', sizeBytes: 482113, uploadedAt: ago(86) },
  { id: 'doc2', docType: 'proof_of_address', originalFilename: 'electricity-bill.pdf', sizeBytes: 120331, uploadedAt: ago(86) },
];
const kyc = { status: 'approved', submittedAt: ago(86), decidedAt: ago(85), reviewerNotes: null, history: [{ status: 'submitted', changedAt: ago(86) }, { status: 'under_review', changedAt: ago(85.6) }, { status: 'approved', changedAt: ago(85) }] };
const sms = { mode: 'success', delayMs: 200, updatedAt: ago(12) };
const refunds = [
  { id: 'REF-12', merchantId: SHOP, paymentId: data.sales[9].id, amountMinor: data.sales[9].amountMinor, reason: 'Wrong size of uniform returned', status: 'pending', decidedAt: null, decisionNote: null, createdAt: ago(0.6) },
  { id: 'REF-11', merchantId: SHOP, paymentId: data.sales[30].id, amountMinor: data.sales[30].amountMinor, reason: 'Charged twice', status: 'approved', decidedAt: ago(5), decisionNote: 'Checked', createdAt: ago(6) },
];
const deadLetters = [{ id: 'DLQ-7', kind: 'callback', provider: 'mobile_money_momo', paymentId: 'PAY-41230', payload: {}, error: 'The provider sent an answer we could not read', attempts: 5, status: 'pending', resolvedAt: null, resolutionNote: null, createdAt: ago(0.4) }];

const rateFor = (from, to) => ({ 'USD:SSP': 1295, 'SSP:USD': 1 / 1295 })[`${from}:${to}`] || 1;
const cardOwner = () => [...data.cards, ...data.otherCards];
const card = (id) => find(cardOwner(), id, 'Card');
const saving = (id) => find(data.savings, id, 'Savings');
const shop = (id) => find(data.merchants, id, 'Shop');

function dashboard() {
  const all = [...data.platformPayments, ...data.payments];
  const settled = all.filter((p) => p.status === 'settled');
  const volume = {};
  const days = new Map(Array.from({ length: 14 }, (_, i) => ago(13 - i).slice(0, 10)).map((date) => [date, { date, count: 0, volumeMinorByCurrency: {} }]));
  for (const p of settled) {
    volume[p.currency] = (volume[p.currency] || 0) + Number(p.amountMinor);
    const day = days.get(p.updatedAt.slice(0, 10));
    if (!day) continue;
    day.count += 1;
    day.volumeMinorByCurrency[p.currency] = String(Number(day.volumeMinorByCurrency[p.currency] || 0) + Number(p.amountMinor));
  }
  const people = data.customers;
  const approved = people.filter((c) => c.kycStatus === 'approved').length;
  return {
    customers: { total: people.length, active: people.filter((c) => c.status === 'active').length },
    wallets: { active: Math.round(approved * 1.6), currencyDistribution: { SSP: approved + 21, USD: Math.round(approved * 0.6) } },
    kyc: { pending: data.kycCases.length, approved },
    transactions: { totalVolumeMinorByCurrency: Object.fromEntries(Object.entries(volume).map(([k, v]) => [k, String(v)])), successful: settled.length, failed: all.filter((p) => p.status === 'failed').length, trend: [...days.values()] },
    merchants: { total: data.merchants.length, active: data.merchants.filter((m) => m.status === 'active').length },
    riskAlerts: [
      ...all.filter((p) => p.status === 'under_review').map((p) => ({ type: 'payment_under_review', entityType: 'Payment', entityId: p.id, since: p.updatedAt })),
      ...data.merchants.filter((m) => m.kybStatus === 'under_review').map((m) => ({ type: 'merchant_kyb_stale', entityType: 'Shop', entityId: m.businessName, since: m.updatedAt })),
      { type: 'wallet_frozen_stale', entityType: 'Wallet', entityId: 'WAL-2087', since: ago(9) },
    ],
  };
}

const withPeople = (e) => {
  const brief = (id) => id && byId(id) && { id, name: nameOf(id), phone: byId(id).phone };
  return { ...e, actorRoles: byId(e.actorId)?.roles || [], actor: brief(e.actorId) || null, subject: e.entityType === 'User' ? brief(e.entityId) || null : null };
};
const CATEGORY = { sign_in: /^(auth|device)\./, money: /^(payment|wallet|fx|card|savings|beneficiary)\./, identity: /^kyc\./ };
function activity(q = {}) {
  const page = Number(q.page || 1);
  const limit = Number(q.limit || 100);
  const list = data.events.filter(
    (e) =>
      (!q.userId || e.actorId === q.userId || e.entityId === q.userId) &&
      (!q.category || (q.category === 'staff' ? String(e.actorId).startsWith('STF') : CATEGORY[q.category].test(e.action))) &&
      (!q.from || e.createdAt >= q.from) && (!q.to || e.createdAt < q.to),
  );
  return { events: list.slice((page - 1) * limit, page * limit).map(withPeople), page, hasMore: list.length > page * limit };
}

function report({ granularity = 'day' } = {}) {
  const buckets = new Map();
  for (const s of data.sales.filter((x) => x.status === 'settled')) {
    const period = s.updatedAt.slice(0, granularity === 'month' ? 7 : 10);
    const b = buckets.get(period) || { period, currency: 'SSP', count: 0, gross: 0 };
    b.count += 1;
    b.gross += Number(s.amountMinor);
    buckets.set(period, b);
  }
  return [...buckets.values()].map(({ gross, ...b }) => ({ ...b, grossMinor: String(gross), feeMinor: '0', netMinor: String(gross) })).sort((a, b) => (a.period < b.period ? -1 : 1));
}

const products = () => {
  const open = data.cards.filter((c) => c.status !== 'closed');
  const free = (sources) => sources.filter((s) => !open.some((c) => c.sourceId === s.sourceId && c.isHolder && c.currency === s.currency));
  const source = (sourceId, currency, label) => ({ sourceId, currency, label });
  return {
    identityVerified: true, sandbox: true, priceMinor: data.settings.cardPriceMinor, oneTimeFeeMinor: { SSP: '0', USD: '0' },
    products: [
      ['anaya', 'Anaya Card', 'Savings for a child and their future. Card spending stays off until you set an allowance.', data.savings.map((s) => source(s.id, s.currency, `${s.childName}, ${s.goalName}`))],
      ['personal', 'Personal Card', 'For everyday spending from your own wallet.', data.wallets.filter((w) => w.ownerType === 'user').map((w) => source(w.id, w.currency, w.label))],
      ['entrepreneurs', 'Entrepreneurs Card', 'For business costs, paid from your business balance.', [source(SHOP, 'SSP', 'Deng General Trading')]],
      ['family', 'Family Card', 'For family members to spend from the shared family wallet, within their limits.', [source('w-fam', 'SSP', 'Deng household')]],
    ].map(([type, name, description, sources]) => ({ type, name, description, sources: free(sources) })),
  };
};

function decideApproval({ id, user, body }) {
  const request = find(data.approvals, id, 'Request');
  if (request.requestedByUserId === user.id) refuse(403, 'You asked for this, so someone else must decide it.');
  Object.assign(request, { status: body.decision === 'approve' ? 'approved' : 'rejected', decidedAt: now(), decidedByUserId: user.id, decisionReason: body.reason || null });
  data.addEvent(user.id, `admin.approval.${request.status}`, { entityType: 'ApprovalRequest', entityId: id, after: { reason: request.reason } });
  return request;
}
function askApproval(type, entityType, entityId, reason, user) {
  const request = { id: newId('APR'), type, entityType, entityId, payload: {}, reason, status: 'pending', requestedByUserId: user.id, requestedByRoles: user.roles, decidedAt: null, decisionReason: null, lastExecutionError: null, createdAt: now(), updatedAt: now() };
  data.approvals.unshift(request);
  data.addEvent(user.id, 'admin.approval.requested', { entityType, entityId, after: { reason } });
  return { ...request, approvalRequestId: request.id };
}
const setWallet = (id, status, reason = null) => Object.assign(find(data.wallets, id, 'Wallet'), { status, frozenReason: reason, frozenAt: status === 'frozen' ? now() : null, frozenBy: status === 'frozen' ? 'owner' : null });
const platformList = () => [...data.payments, ...data.platformPayments].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
const anyPayment = (id) => find(platformList(), id, 'Payment');
const setPayment = (id, status, note) => {
  const p = anyPayment(id);
  p.history.push({ status, changedAt: now(), note: note || null });
  return Object.assign(p, { status, updatedAt: now(), complianceStatus: status === 'settled' ? 'cleared' : p.complianceStatus });
};
const newStaffPassword = () => `Beela-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 6)}`;

/** [method, address, answer]. `:name` parts arrive as arguments beside the body, the query and who is signed in. */
const routes = [
  // Signing in
  ['post', '/auth/login', ({ body }) => {
    const digits = (v) => String(v || '').replace(/\D/g, '');
    const user = everyone().find((p) => digits(p.phone) === digits(body.phone)) || refuse(401, 'Invalid phone number or password');
    data.addEvent(user.id, 'auth.login.success');
    return session(user);
  }],
  ['post', '/auth/refresh', ({ body }) => session(byId(body.refreshToken.slice(5)))],
  ['post', '/auth/logout', () => ({})],
  ['post', '/auth/register', ({ body }) => ({ userId: ME, phone: body.phone, ...codes })],
  ['post', '/auth/otp/request', () => codes],
  ['post', '/auth/forgot-password', () => codes],
  ['post', '/auth/reset-password', () => ({})],
  ['post', '/auth/otp/verify', ({ body }) => (body.code === '247247' ? session(byId(ME)) : refuse(400, 'That code is not right. The demo code is 247247.'))],
  ['post', '/auth/change-password', () => ({})],
  ['post', '/auth/pin', () => ({})],
  ['put', '/auth/pin', () => ({})],
  ['get', '/me', ({ user }) => user],
  ['patch', '/me', ({ user, body }) => Object.assign(user, body)],
  ['get', '/me/consents', () => ({ consents })],
  ['post', '/me/consents', ({ body }) => ({ consents: (consents = consents.map((c) => (c.type === body.type ? { ...c, granted: body.granted } : c))) })],
  ['get', '/me/devices', () => ({ devices })],
  ['delete', '/me/devices/:id', ({ id }) => Object.assign(find(devices, id), { status: 'revoked' })],
  ['get', '/me/notifications', () => ({ notifications: data.notifications })],
  ['post', '/me/notifications/:id/read', ({ id }) => Object.assign(find(data.notifications, id), { readAt: now() })],
  ['get', '/kyc/status', () => kyc],
  ['get', '/kyc/documents', () => ({ documents })],
  ['post', '/kyc/documents', () => { const doc = { id: newId('doc'), docType: 'national_id', originalFilename: 'uploaded-document.jpg', sizeBytes: 310220, uploadedAt: now() }; documents.push(doc); return doc; }],
  ['post', '/kyc/submit', () => Object.assign(kyc, { status: 'under_review', submittedAt: now(), history: [...kyc.history, { status: 'submitted', changedAt: now() }] })],
  ['get', '/kyc/documents/:id/access-token', ({ id }) => ({ storageKey: id, token: 'demo', expiresIn: 300 })],

  // Wallets, exchange and payments
  ['get', '/wallets', () => ({ wallets: data.wallets })],
  ['post', '/wallets', ({ body }) => { if (data.wallets.some((w) => w.currency === body.currency && w.ownerType === 'user')) refuse(409, `You already have a ${body.currency} wallet.`); const w = { ...data.wallets[0], id: newId('w'), ...body }; data.wallets.push(w); balances[w.id] = 0; return w; }],
  ['get', '/wallets/:id', ({ id }) => find(data.wallets, id, 'Wallet')],
  ['get', '/wallets/:id/balance', ({ id }) => { const w = find(data.wallets, id, 'Wallet'); const m = String(balances[id]); return { walletId: id, currency: w.currency, ledgerMinor: m, availableMinor: m, heldMinor: '0', pendingMinor: '0' }; }],
  ['get', '/wallets/:id/transactions', ({ id }) => ({ entries: data.payments.filter((p) => p.sourceWalletId === id).map((p) => ({ id: `${p.id}-e`, transactionId: p.ledgerTransactionId, direction: p.direction, amountMinor: p.amountMinor, amount: (Number(p.amountMinor) / 100).toLocaleString('en', { minimumFractionDigits: 2 }), currency: p.currency, transactionType: p.type, transactionState: 'posted', correlationId: p.correlationId, externalReference: p.receiptNumber, description: p.memo, createdAt: p.createdAt })) })],
  ['post', '/wallets/:id/activate', ({ id }) => setWallet(id, 'active')],
  ['post', '/wallets/:id/freeze', ({ id, body }) => setWallet(id, 'frozen', body?.reason)],
  ['post', '/wallets/:id/unfreeze', ({ id }) => setWallet(id, 'active')],
  ['post', '/wallets/:id/transfers', ({ id, body }) => { checkPin(body.pin); const p = spend(id, body.amountMinor, { type: 'wallet_transfer', memo: body.memo || 'Between your wallets', destinationWalletId: body.destinationWalletId }); if (body.destinationWalletId in balances) balances[body.destinationWalletId] += Number(body.amountMinor); return p; }],
  ['get', '/fx/rates', ({ query }) => ({ baseCurrency: query.base, quoteCurrency: query.quote, midRate: String(rateFor(query.base, query.quote)), fetchedAt: now(), validUntil: ahead(0.01) })],
  ['post', '/fx/quotes', ({ body }) => { const mid = rateFor(body.sourceCurrency, body.targetCurrency); const q = { id: newId('FX'), ...body, midRate: mid.toFixed(6), spreadBps: 100, effectiveRate: (mid * 0.99).toFixed(6), feeMinor: '0', targetAmountMinor: String(Math.round(Number(body.sourceAmountMinor) * mid * 0.99)), status: 'active', expiresAt: ahead(1 / 1440), lockedUntil: null }; quotes.set(q.id, q); return q; }],
  ['post', '/fx/quotes/:id/lock', ({ id }) => Object.assign(quotes.get(id), { status: 'locked', lockedUntil: ahead(5 / 1440), expiresAt: ahead(5 / 1440) })],
  ['post', '/fx/quotes/:id/convert', ({ id, body }) => { const q = quotes.get(id); const p = spend(body.sourceWalletId, q.sourceAmountMinor, { type: 'fx_conversion', memo: `Exchanged ${q.sourceCurrency} to ${q.targetCurrency}` }); balances[body.targetWalletId] += Number(q.targetAmountMinor); return { ...q, status: 'consumed', transactionId: p.ledgerTransactionId }; }],
  ['get', '/beneficiaries', () => ({ beneficiaries: data.beneficiaries })],
  ['get', '/beneficiaries/banks', () => ({ banks: data.settings.banks.filter((b) => b.active) })],
  ['post', '/beneficiaries', ({ body }) => { const b = { id: newId('b'), phone: null, accountRef: null, bankCode: null, bankName: data.settings.banks.find((x) => x.code === body.bankCode)?.name || null, status: 'active', createdAt: now(), ...body }; data.beneficiaries.push(b); return b; }],
  ['delete', '/beneficiaries/:id', ({ id }) => { data.beneficiaries.splice(data.beneficiaries.indexOf(find(data.beneficiaries, id)), 1); return {}; }],
  ['get', '/payments', () => ({ payments: data.payments })],
  ['get', '/payments/:id', ({ id }) => drafts.get(id) || anyPayment(id)],
  ['post', '/payments', ({ body }) => {
    const to = data.beneficiaries.find((b) => b.id === body.beneficiaryId);
    const request = data.paymentRequests.find((r) => r.id === body.merchantPaymentRequestId);
    const wallet = find(data.wallets, body.sourceWalletId, 'Wallet');
    const rail = to && to.type !== 'internal' ? to.type : 'internal';
    const amountMinor = body.amountMinor || request?.amountMinor;
    const draft = makePayment({ type: request ? 'merchant_payment' : rail === 'internal' ? 'p2p_transfer' : 'external_payout', rail, sourceWalletId: wallet.id, currency: wallet.currency, amountMinor, status: 'authorized', beneficiaryId: to?.id || null, merchantPaymentRequestId: request?.id || null, memo: body.memo || (request ? 'Deng General Trading' : `To ${to?.label || 'someone'}`), providerChargeMinor: data.providers.find((p) => p.provider === rail)?.chargeMinor[wallet.currency] || '0' });
    drafts.set(draft.id, draft);
    return draft;
  }],
  ['post', '/payments/:id/confirm', ({ id, body }) => {
    checkPin(body.pin);
    const draft = drafts.get(id) || refuse(404, 'Payment not found');
    if (balances[draft.sourceWalletId] < Number(draft.totalMinor)) refuse(409, 'There is not enough money in this wallet.', 'INSUFFICIENT_FUNDS');
    balances[draft.sourceWalletId] -= Number(draft.totalMinor);
    drafts.delete(id);
    Object.assign(draft, { status: 'settled', updatedAt: now(), history: [...draft.history, { status: 'settled', changedAt: now(), note: null }] });
    data.payments.unshift(draft);
    data.addEvent(ME, 'payment.settled', { entityType: 'Payment', entityId: id, after: { amountMinor: draft.amountMinor, currency: draft.currency } });
    const request = data.paymentRequests.find((r) => r.id === draft.merchantPaymentRequestId);
    if (request) Object.assign(request, { status: 'paid', paidAt: now(), paymentId: id });
    return draft;
  }],
  ['get', '/payments/:id/receipt', ({ id }) => { const p = anyPayment(id); return { ...p, paymentId: p.id, settledAt: p.updatedAt }; }],
  ['post', '/demo/service', ({ body }) => spend(body.walletId || (body.currency === 'USD' ? 'w-usd' : 'w-ssp'), body.amountMinor, { type: body.type || 'bill_payment', memo: body.memo })],

  // Family, cards and savings
  ['get', '/family/me', () => ({ family: data.family, myMembership: data.members[0] })],
  ['post', '/family', () => refuse(409, 'You already have a family account.')],
  ['get', '/family/:id/members', () => ({ members: data.members })],
  ['post', '/family/:id/invitations', () => ({ id: newId('inv'), devToken: 'DENG-4471', expiresAt: ahead(7) })],
  ['post', '/family/invitations/accept', () => refuse(404, 'That invitation code is not valid.')],
  ['patch', '/family/:fid/members/:id', ({ id, body }) => Object.assign(data.members.find((m) => m.userId === id), body)],
  ['delete', '/family/:fid/members/:id', ({ id }) => { data.members.splice(data.members.findIndex((m) => m.userId === id), 1); return {}; }],
  ['get', '/cards/products', products],
  ['get', '/cards', () => ({ cards: data.cards })],
  ['post', '/cards', ({ body }) => {
    checkPin(body.pin);
    const child = data.savings.find((s) => s.id === body.sourceId);
    const price = data.settings.cardPriceMinor[body.currency];
    spend(body.currency === 'USD' ? 'w-usd' : 'w-ssp', price, { type: 'card_order', memo: 'Price of a new card' });
    const made = data.makeCard({ type: body.type, sourceId: body.sourceId, currency: body.currency, priceMinor: price, nameOnCard: child?.childName || 'Nyandeng Deng', businessName: body.type === 'entrepreneurs' ? 'Deng General Trading' : null, ...(child && { dailyLimitMinor: '0', monthlyLimitMinor: '0' }) });
    data.cards.push(made);
    return made;
  }],
  ['get', '/cards/:id/payments', ({ id }) => ({ payments: card(id).type === 'personal' ? data.payments.filter((p) => p.type === 'merchant_payment') : [] })],
  ['post', '/cards/:id/activate', ({ id, body }) => { checkPin(body.pin); return Object.assign(card(id), { status: 'active', activatedAt: now() }); }],
  ['post', '/cards/:id/freeze', ({ id }) => Object.assign(card(id), { status: 'frozen', frozenBy: 'holder' })],
  ['post', '/cards/:id/unfreeze', ({ id }) => Object.assign(card(id), { status: 'active', frozenBy: null })],
  ['post', '/cards/:id/close', ({ id, body }) => Object.assign(card(id), { status: 'closed', closedAt: now(), closeReason: body.reason })],
  ['patch', '/cards/:id/limits', ({ id, body }) => Object.assign(card(id), body)],
  ['get', '/savings', () => ({ savings: data.savings })],
  ['post', '/savings', ({ body }) => { const s = { id: newId('s'), targetMinor: null, targetDate: null, ...body, status: 'active', savedMinor: '0', interestMinor: '0', interestBps: 300, automatic: null, cardId: null, createdAt: now() }; data.savings.push(s); return s; }],
  ['post', '/savings/:id/deposits', ({ id, body }) => { checkPin(body.pin); const s = saving(id); spend(body.sourceWalletId, body.amountMinor, { type: 'savings_deposit', memo: `${s.childName}, ${s.goalName}` }); s.savedMinor = String(Number(s.savedMinor) + Number(body.amountMinor)); return s; }],
  ['post', '/savings/:id/withdrawals', ({ id, body }) => { checkPin(body.pin); const s = saving(id); if (Number(s.savedMinor) < Number(body.amountMinor)) refuse(409, 'There is less than that in these savings.'); s.savedMinor = String(Number(s.savedMinor) - Number(body.amountMinor)); balances[body.destinationWalletId || (s.currency === 'USD' ? 'w-usd' : 'w-ssp')] += Number(body.amountMinor); return s; }],
  ['put', '/savings/:id/automatic', ({ id, body }) => { const s = saving(id); s.automatic = { amountMinor: body.amountMinor, dayOfMonth: body.dayOfMonth, sourceWalletId: body.sourceWalletId, nextRunOn: ahead(20).slice(0, 10), lastRunOn: null, lastProblem: null }; return s; }],
  ['delete', '/savings/:id/automatic', ({ id }) => Object.assign(saving(id), { automatic: null })],

  // Shops
  ['get', '/merchants', () => ({ merchants: data.merchants.filter((m) => m.ownerUserId === ME) })],
  ['post', '/merchants', () => refuse(409, 'The demo already has a shop.')],
  ['get', '/pay/resolve', ({ query }) => { const r = data.paymentRequests.find((x) => x.reference === query.reference?.trim() || x.id === query.requestId) || refuse(404, 'No payment has that code. Try QR-3318.'); return { ...r, merchantName: 'Deng General Trading', payable: r.status === 'active' }; }],
  ['get', '/merchants/payment-requests/:id/qr', async ({ id }) => {
    const { default: QRCode } = await import('qrcode');
    const r = find(data.paymentRequests, id);
    return { requestId: id, qrImageDataUrl: await QRCode.toDataURL(`beelapay://pay?ref=${r.reference}`, { margin: 1, width: 320, color: { dark: '#221A5E' } }) };
  }],
  ['delete', '/merchants/payment-requests/:id', ({ id }) => Object.assign(find(data.paymentRequests, id), { status: 'cancelled' })],
  ['get', '/merchants/:id', ({ id }) => shop(id)],
  ['patch', '/merchants/:id', ({ id, body }) => Object.assign(shop(id), body)],
  ['post', '/merchants/:id/kyb/submit', ({ id }) => Object.assign(shop(id), { kybStatus: 'submitted' })],
  ['get', '/merchants/:id/balance', ({ id, query }) => ({ currency: query.currency, ledgerMinor: String(data.shopBalance[query.currency]), accountCode: `shop:${id}` })],
  ['get', '/merchants/:id/transactions', ({ query }) => ({ transactions: filterBy(data.sales, query, ['status']) })],
  ['get', '/merchants/:id/settlements', () => ({ settlements: data.sales.filter((s) => s.status === 'settled') })],
  ['get', '/merchants/:id/reports', ({ query }) => ({ report: report(query) })],
  ['get', '/merchants/:id/payment-requests', ({ query }) => ({ requests: filterBy(data.paymentRequests, query, ['status']) })],
  ['post', '/merchants/:id/payment-requests', ({ id, body }) => { const r = { id: newId('rq'), merchantId: id, reference: `QR-${3318 + (counter += 1)}`, currency: 'SSP', amountMinor: null, memo: null, status: 'active', expiresAt: ahead(1), paymentId: null, paidAt: null, createdAt: now(), ...body }; data.paymentRequests.unshift(r); return r; }],
  ['get', '/merchants/:id/refund-requests', () => ({ requests: refunds })],
  ['post', '/merchants/:id/refund-requests', ({ id, body }) => { const r = { id: newId('REF'), merchantId: id, status: 'pending', decidedAt: null, decisionNote: null, createdAt: now(), ...body }; refunds.unshift(r); return r; }],

  // Administration
  ['get', '/admin/dashboard', dashboard],
  ['get', '/admin/customers', ({ query }) => {
    const q = (query?.q || '').toLowerCase();
    const list = (query.type === 'staff' ? data.staff : query.type === 'customer' ? data.customers : everyone().sort((a, b) => (a.lastActiveAt < b.lastActiveAt ? 1 : -1))).filter((p) => (!q || `${p.legalName} ${p.phone} ${p.email}`.toLowerCase().includes(q)) && (!query.status || p.status === query.status));
    const page = Number(query.page || 1);
    return { customers: list.slice((page - 1) * query.limit, page * query.limit), total: list.length, page, limit: query.limit };
  }],
  ['get', '/admin/customers/:id', ({ id }) => ({ ...(byId(id) || refuse(404, 'Person not found')), wallets: id === ME ? data.wallets.map(({ id: wid, currency, status, visibility }) => ({ id: wid, currency, status, visibility })) : id.startsWith('STF') ? [] : [{ id: `WAL-${id.slice(4)}`, currency: 'SSP', status: 'active', visibility: 'private' }] })],
  ['get', '/admin/customers/:id/documents', ({ id }) => ({ documents: id.startsWith('STF') || byId(id)?.kycStatus === 'not_submitted' ? [] : documents })],
  ['get', '/admin/customers/:id/audit-history', ({ id, query }) => activity({ ...query, userId: id })],
  ['post', '/admin/users/:id/status', ({ id, user, body }) => { const p = byId(id); data.addEvent(user.id, 'admin.account_status.changed', { entityId: id, before: { status: p.status }, after: body }); return Object.assign(p, { status: body.status }); }],
  ['get', '/admin/staff', () => ({ staff: data.staff })],
  ['post', '/admin/staff', ({ user, body }) => { const s = { ...data.staff[1], id: newId('STF'), email: null, status: 'active', lastActiveAt: null, createdAt: now(), ...body }; data.staff.push(s); data.addEvent(user.id, 'staff.created', { entityId: s.id, after: { roles: s.roles } }); return { staff: s, password: newStaffPassword() }; }],
  ['put', '/admin/staff/:id/roles', ({ id, user, body }) => { const p = byId(id); data.addEvent(user.id, 'staff.roles_changed', { entityId: id, before: { roles: p.roles }, after: { roles: body.roles } }); p.roles = [...p.roles.filter((r) => ['customer', 'merchant', 'master', 'attached'].includes(r)), ...body.roles]; return p; }],
  ['post', '/admin/staff/:id/password', ({ id, user }) => { data.addEvent(user.id, 'staff.password_reset', { entityId: id }); return { password: newStaffPassword() }; }],
  ['get', '/admin/audit-events', ({ query }) => activity(query)],
  ['get', '/admin/kyc/cases', ({ query }) => ({ cases: filterBy(data.kycCases, query, ['status']) })],
  ['post', '/admin/kyc/cases/:id/decision', ({ id, user, body }) => { const c = data.kycCases.find((x) => x.userId === id); data.addEvent(user.id, 'kyc.decision', { entityId: id, before: { status: c.status }, after: body }); Object.assign(byId(id), { kycStatus: body.status }); if (['approved', 'rejected'].includes(body.status)) data.kycCases.splice(data.kycCases.indexOf(c), 1); return Object.assign(c, { status: body.status }); }],
  ['get', '/admin/approvals', ({ query }) => ({ requests: filterBy(data.approvals, query, ['status', 'type']) })],
  ['get', '/admin/approvals/:id', ({ id }) => find(data.approvals, id)],
  ['post', '/admin/approvals/:id/decision', decideApproval],
  ['post', '/admin/approvals/:id/cancel', ({ id }) => Object.assign(find(data.approvals, id), { status: 'cancelled' })],
  ['post', '/admin/wallets/:id/freeze', ({ id, user, body }) => askApproval('wallet_freeze', 'Wallet', id, body.reason, user)],
  ['post', '/admin/wallets/:id/unfreeze', ({ id, user, body }) => askApproval('wallet_unfreeze', 'Wallet', id, body.reason, user)],
  ['get', '/admin/merchants', ({ query }) => ({ merchants: filterBy(data.merchants, query, ['status', 'kybStatus']) })],
  ['get', '/admin/merchants/:id', ({ id }) => shop(id)],
  ['post', '/admin/merchants/:id/kyb-decision', ({ id, body }) => Object.assign(shop(id), { approve: { kybStatus: 'approved', status: 'active', approvedAt: now() }, reject: { kybStatus: 'rejected', status: 'rejected' }, request_more_info: { kybStatus: 'additional_info_required' } }[body.decision])],
  ['post', '/admin/merchants/:id/status', ({ id, body }) => Object.assign(shop(id), { status: body.status, suspendedReason: body.reason || null })],
  ['get', '/admin/merchants/:id/transactions', () => ({ transactions: data.sales.slice(0, 20) })],
  ['get', '/admin/merchants/:id/settlements', () => ({ settlements: data.sales.slice(3, 20) })],
  ['get', '/admin/merchants/:id/balance', ({ query }) => ({ currency: query.currency, ledgerMinor: String(data.shopBalance[query.currency] || 0), accountCode: 'shop' })],
  ['get', '/admin/refund-requests', ({ query }) => ({ requests: filterBy(refunds, query, ['status']) })],
  ['post', '/admin/refund-requests/:id/decision', ({ id, body }) => Object.assign(find(refunds, id), { status: body.decision === 'approve' ? 'approved' : 'rejected', decidedAt: now(), decisionNote: body.note || null })],
  ['get', '/admin/payments', ({ query }) => ({ payments: filterBy(platformList(), query, ['status']).slice(0, 40) })],
  ['get', '/admin/payments/:id', ({ id }) => anyPayment(id)],
  ['post', '/admin/payments/sweep-stale', () => ({ swept: 0 })],
  ['post', '/admin/payments/:id/compliance-decision', ({ id, body }) => setPayment(id, body.decision === 'approve' ? 'settled' : 'rejected', body.note)],
  ['post', '/admin/payments/:id/manual-resolve', ({ id, body }) => setPayment(id, body.outcome === 'settled' ? 'settled' : 'failed', body.note)],
  ['post', '/admin/payments/:id/reverse', ({ id, user, body }) => askApproval('payment_reversal', 'Payment', id, body.reason, user)],
  ['post', '/admin/payments/:id/refund', ({ id, user, body }) => askApproval('payment_refund', 'Payment', id, body.reason, user)],
  ['get', '/admin/dead-letters', ({ query }) => ({ entries: filterBy(deadLetters, query, ['status']) })],
  ['post', '/admin/dead-letters/:id/recover', ({ id, body }) => Object.assign(find(deadLetters, id), { status: 'resolved', resolvedAt: now(), resolutionNote: body.note || null })],
  ['get', '/admin/payment-providers', () => ({ providers: data.providers })],
  ['patch', '/admin/payment-providers/:id', ({ id, body }) => { const p = data.providers.find((x) => x.provider === id); return Object.assign(p, body, { chargeMinor: { ...p.chargeMinor, ...body.chargeMinor }, updatedAt: now() }); }],
  ['get', '/admin/settings', () => data.settings],
  ['patch', '/admin/settings', ({ user, body }) => { data.addEvent(user.id, 'platform_settings.changed', { entityType: 'PlatformSettings', entityId: 'platform' }); const { cardPriceMinor, savingsInterestBps, banks } = body; if (cardPriceMinor) Object.assign(data.settings.cardPriceMinor, cardPriceMinor); if (savingsInterestBps) Object.assign(data.settings.nextMonthSavingsInterestBps, savingsInterestBps); if (banks) Object.assign(data.settings, { banks, banksAreSamples: false }); return Object.assign(data.settings, { updatedAt: now() }); }],
  ['get', '/admin/sms/config', () => sms],
  ['patch', '/admin/sms/config', ({ body }) => Object.assign(sms, body, { updatedAt: now() })],
  ['get', '/admin/sms/messages', () => ({ messages: data.customers.slice(0, 14).map((c, i) => ({ id: `sms${i}`, to: c.phone, type: ['otp', 'payment_received', 'payment_sent'][i % 3], status: i === 5 ? 'failed' : 'delivered', provider: 'sandbox', queuedAt: ago(0, i), deliveredAt: i === 5 ? null : ago(0, i) })) })],
  ['get', '/admin/ussd/sessions', () => ({ sessions: data.customers.slice(4, 14).map((c, i) => ({ id: `ussd${i}`, sessionId: `ussd${i}`, phoneNumber: c.phone, flow: ['balance', 'send_money', 'pay_shop'][i % 3], step: i % 4 ? 'done' : 'enter_pin', status: i % 4 ? 'completed' : 'active', retryCount: 0, updatedAt: ago(0, i * 0.4), createdAt: ago(0, i * 0.4) })) })],
  ['get', '/admin/enquiries', ({ query }) => ({ enquiries: filterBy(data.enquiries, query, ['status']) })],
  ['patch', '/admin/enquiries/:id', ({ id, body }) => Object.assign(find(data.enquiries, id), body)],
  ['get', '/admin/cards', ({ query }) => ({ cards: filterBy(cardOwner(), query, ['status', 'type']) })],
  ['post', '/admin/cards/:id/status', ({ id, body }) => Object.assign(card(id), { status: body.status, frozenBy: body.status === 'frozen' ? 'admin' : null })],
  ['post', '/admin/cards/:id/test-purchase', ({ id, body }) => { const c = card(id); if (c.status !== 'active') refuse(409, 'This card is not active, so the purchase was declined.'); return { approved: true, status: 'settled', ...body, id: newId('PAY') }; }],
  ['get', '/admin/ledger/wallets/:id', ({ id }) => { const w = data.wallets.find((x) => x.id === id) || { ...data.wallets[0], id, label: 'Customer wallet' }; const m = String(balances[id] ?? 7412000); return { wallet: w, balances: { walletId: id, currency: w.currency, ledgerMinor: m, availableMinor: m, heldMinor: '0', pendingMinor: '0' } }; }],
  ['get', '/admin/ledger/wallets/:id/reconcile', ({ id }) => ({ matches: true, recomputedLedgerMinorUnits: String(balances[id] ?? 7412000), cachedLedgerMinorUnits: String(balances[id] ?? 7412000) })],
  ['get', '/admin/ledger/accounts/:id', ({ id }) => ({ id, code: id, type: 'liability', currency: 'SSP', status: 'active' })],
  ['get', '/admin/ledger/accounts/:id/history', () => ({ entries: [] })],
  ['get', '/admin/ledger/transactions/:id', ({ id }) => ({ transaction: { id, state: 'posted', transaction_type: 'p2p_transfer' }, journalEntries: [] })],
  ['post', '/admin/ledger/transactions/:id/reverse', ({ id, user, body }) => askApproval('ledger_transaction_reversal', 'Transaction', id, body.reason, user)],
  ['get', '/admin/reconciliation/batches', ({ query }) => ({ batches: filterBy(data.batches, query, ['source', 'providerName']) })],
  ['post', '/admin/reconciliation/batches', ({ body, user }) => { const rows = Math.max(0, body.csvContent.trim().split('\n').length - 1); const b = { id: newId('BATCH'), source: body.source, providerName: body.providerName, fileName: body.fileName, status: 'completed', rowCount: rows, matchedCount: rows, unmatchedCount: 0, exceptionCount: 0, duplicateCount: 0, importedByUserId: user.id, createdAt: now() }; data.batches.unshift(b); return b; }],
  ['get', '/admin/reconciliation/batches/:id', ({ id }) => find(data.batches, id)],
  ['get', '/admin/reconciliation/records', ({ query }) => ({ records: filterBy(data.records, query, ['batchId', 'status', 'providerName']) })],
  ['post', '/admin/reconciliation/records/:id/notes', ({ id, body }) => { const r = find(data.records, id); r.investigationNotes.push({ note: body.note, addedAt: now() }); return r; }],
  ['post', '/admin/reconciliation/records/:id/resolve', ({ id, body }) => Object.assign(find(data.records, id), { status: 'resolved', resolution: { resolutionType: body.resolutionType, note: body.note } })],
  ['get', '/admin/reconciliation/reports', () => ({ report: [{ providerName: 'bank_ssipss', matched: 1986, unmatched: 2, exception: 1, duplicate: 0, resolved: 14 }, { providerName: 'mobile_money_momo', matched: 4120, unmatched: 0, exception: 0, duplicate: 1, resolved: 22 }, { providerName: 'mobile_money_mgurush', matched: 1642, unmatched: 0, exception: 0, duplicate: 0, resolved: 9 }] })],
  ['get', '/admin/reconciliation/internal-ledger', () => ({ walletsChecked: 1684, mismatchCount: 0, mismatches: [] })],
].map(([method, path, handler]) => ({ method, handler, names: [...path.matchAll(/:(\w+)/g)].map((m) => m[1]), pattern: new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`) }))
  // An address spelled out in full wins over one with a `:name` in it.
  .sort((a, b) => a.names.length - b.names.length);

/** Used by api/client.js instead of the network when the app is built with VITE_DEMO=true. */
export async function demoAdapter(config) {
  await new Promise((done) => { setTimeout(done, 90); }); // long enough to see the loading state
  const path = config.url.split('?')[0];
  const respond = (status, body) => ({ data: clone(body), status, statusText: '', headers: {}, config, request: {} });
  try {
    const route = routes.find((r) => r.method === config.method && r.pattern.test(path)) || refuse(404, `The demo does not have ${config.method} ${path}`);
    const token = String(config.headers?.Authorization || '').replace('Bearer demo.', '');
    const args = Object.fromEntries(route.names.map((name, i) => [name, decodeURIComponent(path.match(route.pattern)[i + 1])]));
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    return respond(200, await route.handler({ ...args, body, query: config.params || {}, user: byId(token) || byId(ME) }));
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const response = respond(error.status, { error: { message: error.message, code: error.code } });
    throw new AxiosError(error.message, 'ERR_BAD_REQUEST', config, {}, response);
  }
}

export const DEMO_ACCOUNTS = { customer: '+211 912 555 010', super_admin: byId(SUPER).phone, compliance: byId('STF-03').phone, finance: byId('STF-04').phone, support: byId('STF-06').phone };
