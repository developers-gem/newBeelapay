/** The made-up people, shops and payments behind the demo. Nobody here is real. The phone app's demo uses the same family. */
const DAY = 86400000;
const now = Date.now();
export const ago = (days, hours = 0) => new Date(now - days * DAY - hours * 3600000).toISOString();
export const ahead = (days) => ago(-days);

// The same "random" numbers every time, so the demo always looks the same.
let seed = 247;
export const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
export const pick = (list) => list[Math.floor(random() * list.length)];
const between = (a, b) => Math.floor(a + random() * (b - a));

const person = (id, legalName, phone, extra = {}) => ({
  id, legalName, phone, email: `${legalName.split(' ')[0].toLowerCase()}@example.com`, residenceCountry: 'SS', preferredLanguage: 'en',
  phoneVerified: true, emailVerified: true, kycTier: 'tier2', kycStatus: 'approved', status: 'active', roles: ['customer'], hasPin: true,
  createdAt: ago(between(20, 88)), lastActiveAt: ago(between(0, 6), between(0, 23)), ...extra,
});

export const ME = 'USR-1001';
export const SUPER = 'STF-01';

export const staff = [
  person(SUPER, 'Sarah Keji', '+211 920 555 001', { roles: ['super_admin'], lastActiveAt: ago(0, 0.1), createdAt: ago(92) }),
  person('STF-02', 'James Ladu', '+211 920 555 002', { roles: ['admin'], lastActiveAt: ago(0, 1) }),
  person('STF-03', 'Rose Nyandit', '+211 920 555 003', { roles: ['compliance'], lastActiveAt: ago(0, 2) }),
  person('STF-04', 'Peter Wani', '+211 920 555 004', { roles: ['finance_operator'], lastActiveAt: ago(0, 1) }),
  person('STF-05', 'Grace Poni', '+211 920 555 005', { roles: ['finance_approver'], lastActiveAt: ago(0, 5) }),
  person('STF-06', 'John Deng', '+211 920 555 006', { roles: ['support'], lastActiveAt: ago(0, 0.5) }),
  person('STF-07', 'Mary Achol', '+211 920 555 007', { roles: ['merchant_operator', 'support'], lastActiveAt: ago(1) }),
  person('STF-08', 'Simon Taban', '+211 920 555 008', { roles: ['support'], status: 'suspended', lastActiveAt: ago(21) }),
];

export const customers = [
  person(ME, 'Nyandeng Deng', '+211 912 555 010', { roles: ['customer', 'merchant', 'master'], lastActiveAt: ago(0, 0.2), createdAt: ago(87) }),
  person('USR-1002', 'Achol Deng', '+211 921 555 044', { roles: ['customer', 'attached'] }),
  person('USR-1003', 'Garang Deng', '+211 912 555 061', { roles: ['customer', 'attached'], kycTier: 'tier1' }),
  person('USR-1004', 'Mama Rebecca', '+211 927 555 102', { roles: ['customer', 'attached'] }),
  person('USR-1005', 'Majok Garang', '+211 912 555 078'),
  person('USR-1006', 'Garang Lual', '+211 915 555 060', { roles: ['customer', 'merchant'] }),
  person('USR-1007', 'Abuk Garang', '+211 928 555 173', { kycStatus: 'submitted', kycTier: 'tier0', createdAt: ago(1) }),
  person('USR-1008', 'Mary Lado', '+211 922 555 031', { roles: ['customer', 'merchant'] }),
  person('USR-1009', 'Deng Ayuel', '+211 911 555 084', { kycStatus: 'under_review', kycTier: 'tier1' }),
  person('USR-1010', 'Nyibol Akec', '+211 921 555 090', { status: 'restricted' }),
];
const first = 'Abuk Achan Adut Akech Akuol Alek Amer Atong Ayak Ayen Bol Chol Deng Dut Gatwech Joseph Keji Kiden Kuol Ladu Lado Lual Majok Mary Mabior Nhial Nyakim Nyandit Opiyo Pitia Poni Rebecca Santino Sarah Stella Taban Wani Yar'.split(' ');
const last = 'Akol Aguer Alier Atem Ayuel Bul Chuol Deng Duku Gai Garang Jada Kenyi Koang Kuot Lado Laku Lokiri Loro Machar Malual Manyok Mayen Modi Moses Nyok Oketch Riek Ruot Tong Wek Wol'.split(' ');
for (let i = 0; i < 1274; i += 1) {
  const roll = random();
  const waiting = i > 1240;
  customers.push(
    person(`USR-${1011 + i}`, `${pick(first)} ${pick(last)}`, `+211 9${pick(['12', '21', '22', '27', '28'])} 555 ${String(between(100, 999))}`, {
      status: roll > 0.985 ? 'suspended' : roll > 0.95 ? 'pending' : 'active',
      kycStatus: waiting ? pick(['submitted', 'under_review', 'additional_info_required']) : roll > 0.8 ? 'not_submitted' : 'approved',
      kycTier: waiting || roll > 0.8 ? 'tier0' : pick(['tier1', 'tier2']),
      createdAt: ago(((1274 - i) / 1274) ** 1.6 * 85, between(0, 23)),
    }),
  );
}

const wallet = (id, currency, label, extra) => ({
  id, ownerType: 'user', ownerUserId: ME, familyId: null, visibility: 'private', currency, status: 'active', label,
  dailyLimitMinor: '50000000', monthlyLimitMinor: '500000000', createdAt: ago(86), activatedAt: ago(86), frozenAt: null, frozenReason: null, frozenBy: null, closedAt: null, ...extra,
});
export const wallets = [
  wallet('w-ssp', 'SSP', 'Everyday pounds'),
  wallet('w-usd', 'USD', 'Dollars'),
  wallet('w-fam', 'SSP', 'Deng household', { ownerType: 'family', visibility: 'shared', familyId: 'fam-1' }),
];
export const balances = { 'w-ssp': 24850000, 'w-usd': 32000, 'w-fam': 18600000 };

let nextPayment = 41000;
export function makePayment(fields) {
  const at = fields.createdAt || new Date().toISOString();
  const amountMinor = String(fields.amountMinor);
  const charge = fields.providerChargeMinor || '0';
  nextPayment += 1;
  return {
    id: `PAY-${nextPayment}`, rail: 'internal', status: 'settled', sourceWalletId: 'w-ssp', cardId: null, destinationWalletId: null, beneficiaryId: null, merchantId: null,
    merchantPaymentRequestId: null, currency: 'SSP', feeMinor: '0', oneTimeFeeMinor: '0', memo: null, complianceStatus: 'cleared', complianceReason: null, providerRef: null,
    ledgerTransactionId: `TXN-${nextPayment}`, failureReason: null, correlationId: `demo-${nextPayment}`, updatedAt: at, createdAt: at, receiptNumber: `BP-${nextPayment}`, direction: 'debit',
    history: [{ status: 'initiated', changedAt: at, note: null }, { status: fields.status || 'settled', changedAt: at, note: null }],
    ...fields, amountMinor, providerChargeMinor: charge, totalMinor: String(BigInt(amountMinor) + BigInt(charge)),
  };
}

/** Nyandeng's own history, newest first. */
export const payments = [
  ['merchant_payment', 'Konyo Fresh Market', 820000, 'SSP', 0, 2],
  ['p2p_transfer', 'From Majok Garang', 4000000, 'SSP', 0, 5, 'credit'],
  ['bill_payment', 'Electricity, meter 0143 2218', 2000000, 'SSP', 1, 0],
  ['p2p_transfer', 'To Achol Deng', 1500000, 'SSP', 1, 4],
  ['airtime', 'Airtime, +211 912 555 010', 300000, 'SSP', 2, 0],
  ['deposit', 'From Akuol Deng, London', 15000, 'USD', 3, 0, 'credit'],
  ['savings_deposit', 'Anaya, school fees', 1000000, 'SSP', 4, 0],
  ['school_fees', 'Juba Hills Primary School', 4500000, 'SSP', 6, 0],
  ['merchant_payment', 'Nile Pharmacy', 640000, 'SSP', 7, 0],
  ['salary', 'Salary, White Nile Logistics', 42000000, 'SSP', 9, 0, 'credit'],
  ['external_payout', 'Bank account of Deng Ayuel', 6000000, 'SSP', 11, 0],
  ['fx_conversion', 'Exchanged USD to SSP', 5000, 'USD', 12, 0],
].map(([type, memo, amountMinor, currency, days, hours, direction = 'debit']) =>
  makePayment({ type, memo, amountMinor, currency, direction, createdAt: ago(days, hours), sourceWalletId: currency === 'USD' ? 'w-usd' : 'w-ssp', rail: type === 'external_payout' ? 'bank_ssipss' : 'internal' }),
);

/** Two weeks of everyone else's payments, for the administration area. */
export const platformPayments = [];
for (let day = 0; day < 14; day += 1) {
  const count = Math.round(118 + 46 * Math.sin((13 - day) / 2.1) + (13 - day) * 6 + random() * 18);
  for (let i = 0; i < count; i += 1) {
    const roll = random();
    const usd = random() > 0.9;
    platformPayments.push(
      makePayment({
        type: pick(['p2p_transfer', 'p2p_transfer', 'merchant_payment', 'merchant_payment', 'airtime', 'bill_payment', 'external_payout', 'school_fees']),
        rail: pick(['internal', 'internal', 'internal', 'bank_ssipss', 'mobile_money_momo', 'mobile_money_mgurush']),
        amountMinor: usd ? between(400, 24000) : between(8, 950) * 10000, currency: usd ? 'USD' : 'SSP',
        status: roll > 0.997 ? 'under_review' : roll > 0.975 ? 'failed' : 'settled', failureReason: roll > 0.975 && roll <= 0.997 ? 'The provider did not answer in time' : null,
        complianceStatus: roll > 0.997 ? 'flagged' : 'cleared', complianceReason: roll > 0.997 ? 'Unusually large for this customer' : null,
        createdAt: ago(day, (i / count) * 20), sourceWalletId: `WAL-${between(2000, 3900)}`,
      }),
    );
  }
}

const beneficiary = (id, type, label, extra) => ({ id, type, label, phone: null, accountRef: null, bankCode: null, bankName: null, currency: 'SSP', status: 'active', createdAt: ago(60), ...extra });
export const beneficiaries = [
  beneficiary('b1', 'internal', 'Achol Deng', { phone: '+211 921 555 044' }),
  beneficiary('b2', 'internal', 'Majok Garang', { phone: '+211 912 555 078' }),
  beneficiary('b3', 'internal', 'Mama Rebecca', { phone: '+211 927 555 102' }),
  beneficiary('b5', 'bank_ssipss', 'Deng Ayuel', { accountRef: '0044 1829 33', bankCode: 'EQUITY', bankName: 'Equity Bank South Sudan' }),
  beneficiary('b6', 'mobile_money_momo', 'Aunt Nyibol', { accountRef: '+211 921 555 090' }),
];

export const notifications = [
  ['Majok Garang sent you 40,000 SSP', 'It is in your everyday wallet now.', 0.2, false],
  ['School fees are due on Friday', 'Juba Hills Primary School, term 1: 45,000 SSP.', 0.8, false],
  ['Garang reached 80% of the weekly limit', '8,000 of 10,000 SSP from the family wallet.', 1.2, false],
  ['Anaya earned interest', '842.50 SSP was added to the school fees savings.', 2, true],
  ['New phone signed in', 'If this was not you, open Profile & security and remove it.', 4, true],
].map(([title, body, days, read], i) => ({ id: `n${i}`, type: 'info', title, body, paymentId: null, readAt: read ? ago(days) : null, createdAt: ago(days) }));

const member = (userId, name, role, permissions, daily, monthly) => ({
  userId, name, role, status: 'active', sharedWalletPermissions: permissions, limits: [{ currency: 'SSP', dailyLimitMinor: String(daily), monthlyLimitMinor: String(monthly) }], restrictedTransactionTypes: [], joinedAt: ago(80),
});
export const family = { id: 'fam-1', masterUserId: ME, name: 'Deng household', status: 'active', maxAttachedAccounts: 5, sharedWalletId: 'w-fam' };
export const members = [
  member(ME, 'Nyandeng Deng', 'master', ['view', 'initiate_transaction', 'approve_transaction'], 0, 0),
  member('USR-1002', 'Achol Deng', 'attached', ['view', 'initiate_transaction'], 1500000, 9000000),
  member('USR-1003', 'Garang Deng', 'attached', ['view'], 200000, 1000000),
  member('USR-1004', 'Mama Rebecca', 'attached', ['view', 'initiate_transaction'], 500000, 4000000),
];

const PRODUCT_NAMES = { anaya: 'Anaya Card', personal: 'Personal Card', entrepreneurs: 'Entrepreneurs Card', family: 'Family Card' };
export const makeCard = (fields) => ({
  id: `CARD-${between(1000, 9999)}`, productName: PRODUCT_NAMES[fields.type], holderUserId: ME, isHolder: true, sourceId: 'w-ssp', currency: 'SSP', nameOnCard: 'Nyandeng Deng', businessName: null, last4: String(between(1000, 9999)),
  expiryMonth: 11, expiryYear: 2029, status: 'issued', frozenBy: null, closeReason: null, dailyLimitMinor: '5000000', monthlyLimitMinor: '25000000', priceMinor: '708333', createdAt: new Date().toISOString(), activatedAt: null, closedAt: null, ...fields,
});
export const cards = [
  makeCard({ type: 'personal', last4: '4821', status: 'active', createdAt: ago(60), activatedAt: ago(58) }),
  makeCard({ type: 'family', last4: '7702', status: 'active', holderUserId: 'USR-1002', isHolder: false, nameOnCard: 'Achol Deng', sourceId: 'w-fam', dailyLimitMinor: '1500000', monthlyLimitMinor: '9000000', createdAt: ago(48), activatedAt: ago(47) }),
  makeCard({ id: 'CARD-0377', type: 'anaya', last4: '0377', nameOnCard: 'Anaya', sourceId: 's1', dailyLimitMinor: '0', monthlyLimitMinor: '0', createdAt: ago(5) }),
];
export const otherCards = customers.slice(10, 58).map((c, i) =>
  makeCard({ type: ['personal', 'family', 'entrepreneurs', 'personal', 'anaya'][i % 5], holderUserId: c.id, isHolder: false, nameOnCard: c.legalName, status: i % 11 === 6 ? 'frozen' : i % 7 === 3 ? 'issued' : 'active', frozenBy: i % 11 === 6 ? 'holder' : null, createdAt: ago(3 + i) }),
);

const savingsRow = (id, childName, goalName, currency, savedMinor, targetMinor, interestMinor, automatic, cardId) => ({
  id, childName, goalName, currency, targetMinor, targetDate: '2028-01-31', status: 'active', savedMinor, interestMinor, interestBps: 300, automatic, cardId, createdAt: ago(75),
});
export const savings = [
  savingsRow('s1', 'Anaya', 'School fees', 'SSP', '18000000', '45000000', '84250', { amountMinor: '1000000', dayOfMonth: 5, sourceWalletId: 'w-ssp', nextRunOn: ahead(7).slice(0, 10), lastRunOn: ago(24).slice(0, 10), lastProblem: null }, 'CARD-0377'),
  savingsRow('s2', 'Garang', 'First laptop', 'USD', '14000', '35000', '61', null, null),
];

const merchant = (id, ownerUserId, businessName, businessCategory, extra = {}) => ({
  id, ownerUserId, businessName, businessType: 'sole_proprietor', businessCategory, registrationNumber: `SS-${between(10000, 99999)}`, contactPhone: '+211 912 555 010', contactEmail: 'shop@example.com', address: 'Konyo Konyo Market, Juba',
  settlementCurrencies: ['SSP', 'USD'], kybStatus: 'approved', kybDocumentIds: [], kybReason: null, status: 'active', discountRateBps: 0, approvedAt: ago(70), suspendedAt: null, suspendedReason: null, closedAt: null,
  history: [{ status: 'active', changedAt: ago(70), note: 'Approved' }], createdAt: ago(75), updatedAt: ago(3), ...extra,
});
export const SHOP = 'SHOP-301';
export const merchants = [
  merchant(SHOP, ME, 'Deng General Trading', 'retail'),
  merchant('SHOP-302', 'USR-1006', 'Konyo Fresh Market', 'groceries'),
  merchant('SHOP-303', 'USR-1008', 'Nile Pharmacy', 'health'),
  merchant('SHOP-304', 'USR-1005', 'Acacia Hotel', 'hospitality'),
  merchant('SHOP-305', 'USR-1011', 'Juba Books', 'retail', { status: 'pending_approval', kybStatus: 'submitted', approvedAt: null, updatedAt: ago(1) }),
  merchant('SHOP-306', 'USR-1012', 'Gudele Phone Centre', 'electronics', { status: 'pending_approval', kybStatus: 'under_review', approvedAt: null, updatedAt: ago(9) }),
  merchant('SHOP-307', 'USR-1013', 'River Garden Lodge', 'hospitality'),
  merchant('SHOP-308', 'USR-1014', 'Munuki Hardware', 'hardware', { status: 'suspended', suspendedAt: ago(4), suspendedReason: 'Owner asked us to pause it' }),
  ...customers.slice(20, 52).map((c, i) => merchant(`SHOP-${309 + i}`, c.id, `${c.legalName.split(' ')[1]} ${['Store', 'Tailoring', 'Restaurant', 'Kiosk', 'Traders', 'Salon'][i % 6]}`, ['retail', 'fashion', 'food', 'retail', 'wholesale', 'beauty'][i % 6])),
];
export const shopBalance = { SSP: 41265000, USD: 28400 };
export const sales = [];
// The last seven days come to the same totals as in the phone app and under Pay-outs.
const DAY_TOTALS = [186400, 236400, 198000, 156300, 128900, 161500, 139800];
for (let day = 0; day < 30; day += 1) {
  const count = between(18, 32);
  const parts = Array.from({ length: count }, () => between(4, 30));
  const whole = parts.reduce((a, b) => a + b);
  let left = DAY_TOTALS[day] ?? between(1100, 1900) * 100;
  const total = left;
  const start = new Date();
  start.setHours(day ? 8 : 0, 0, 0, 0);
  start.setDate(start.getDate() - day);
  const length = day ? 12 * 3600e3 : Date.now() - start.getTime();
  for (let i = 0; i < count; i += 1) {
    const amount = i === count - 1 ? left : Math.round((total * parts[i]) / whole / 100) * 100;
    left -= amount;
    const at = new Date(start.getTime() + (length * (count - i)) / (count + 1)).toISOString();
    nextPayment += 1;
    sales.push({ id: `PAY-${nextPayment}`, status: 'settled', currency: 'SSP', amountMinor: String(amount * 100), feeMinor: '0', netMinor: String(amount * 100), receiptNumber: `BP-${nextPayment}`, merchantPaymentRequestId: null, createdAt: at, updatedAt: at });
  }
}
export const paymentRequests = [
  ['QR-3318', 820000, 'Food box', 'active', 0.1], ['QR-3317', null, 'Counter till', 'active', 1], ['QR-3312', 1250000, 'Two uniforms', 'paid', 1.2], ['QR-3307', 3500000, 'Holiday food box', 'paid', 2], ['QR-3299', 640000, 'Cooking oil', 'expired', 6],
].map(([reference, amount, memo, status, days], i) => ({ id: `rq${i}`, merchantId: SHOP, reference, currency: 'SSP', amountMinor: amount && String(amount), memo, status, expiresAt: ago(days - 1), paymentId: null, paidAt: status === 'paid' ? ago(days) : null, createdAt: ago(days) }));

export const kycCases = customers.filter((c) => ['submitted', 'under_review', 'additional_info_required'].includes(c.kycStatus)).map((c) => ({ userId: c.id, customerName: c.legalName, status: c.kycStatus, submittedAt: ago(between(0, 5), between(1, 20)), providerRef: `ID-${between(10000, 99999)}` }));

const event = (actorId, action, days, extra = {}) => ({ id: `ev-${Math.round(days * 1000)}-${action}`, actorId, action, entityType: 'User', entityId: actorId, before: null, after: null, ipAddress: `10.24.${between(1, 60)}.${between(2, 250)}`, approval: null, createdAt: ago(days), ...extra });
export const events = [
  event(SUPER, 'auth.login.success', 0.01),
  event('STF-05', 'admin.approval.approved', 0.05, { entityType: 'ApprovalRequest', entityId: 'APR-88', after: { reason: 'Matches the bank statement' } }),
  event('STF-04', 'admin.approval.requested', 0.08, { entityType: 'Payment', entityId: 'PAY-41102', after: { amountMinor: '640000', currency: 'SSP', reason: 'Paid twice' } }),
  event(ME, 'payment.settled', 0.09, { entityType: 'Payment', entityId: payments[0].id, after: { amountMinor: '820000', currency: 'SSP' } }),
  event('STF-03', 'kyc.decision', 0.12, { entityId: 'USR-1006', before: { status: 'under_review' }, after: { status: 'approved' } }),
  event(null, 'auth.login.failed', 0.14, { entityId: 'USR-1010' }),
  event(ME, 'auth.login.success', 0.2),
  event('STF-06', 'admin.account_status.changed', 0.4, { entityId: 'USR-1010', before: { status: 'active' }, after: { status: 'restricted', reason: 'Lost phone, asked us to pause the account' } }),
  event(SUPER, 'staff.roles_changed', 0.7, { entityId: 'STF-07', before: { roles: ['support'] }, after: { roles: ['merchant_operator', 'support'] } }),
  event('STF-02', 'platform_settings.changed', 1.1, { entityType: 'PlatformSettings', entityId: 'platform' }),
  event(ME, 'card.ordered', 5, { entityType: 'Card', entityId: 'CARD-0377', after: { last4: '0377', status: 'issued' } }),
  ...customers.slice(1, 90).flatMap((c, i) => [event(c.id, 'auth.login.success', 0.06 + i * 0.11), event(c.id, i % 3 ? 'payment.settled' : 'beneficiary.created', 0.07 + i * 0.11, { entityType: 'Payment', entityId: `PAY-${42000 + i}`, after: i % 3 ? { amountMinor: String(between(8, 400) * 10000), currency: 'SSP' } : null })]),
].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export const addEvent = (actorId, action, extra) => events.unshift({ ...event(actorId, action, 0, extra), id: `ev-${events.length}-${Date.now()}` });

const approval = (id, type, entityType, entityId, reason, status, days, by = 'STF-04', extra = {}) => ({
  id, type, entityType, entityId, payload: {}, reason, status, requestedByUserId: by, requestedByRoles: ['finance_operator'], correlationId: id, decidedByUserId: status === 'pending' ? null : 'STF-05', decidedByRoles: [],
  decisionReason: status === 'pending' ? null : 'Checked against the records', decidedAt: status === 'pending' ? null : ago(days - 0.1), resultSummary: null, lastExecutionError: null, createdAt: ago(days), updatedAt: ago(days), ...extra,
});
export const approvals = [
  approval('APR-91', 'payment_refund', 'Payment', 'PAY-41102', 'Customer paid Nile Pharmacy twice, 6,400 SSP', 'pending', 0.1),
  approval('APR-90', 'wallet_freeze', 'Wallet', 'WAL-2210', 'Phone reported stolen', 'pending', 0.3, 'STF-06'),
  approval('APR-89', 'merchant_refund_request_approval', 'Refund', 'REF-12', 'Wrong size of uniform returned', 'pending', 0.6),
  approval('APR-88', 'payment_reversal', 'Payment', 'PAY-41033', 'Sent to the wrong bank account', 'approved', 1),
  approval('APR-86', 'wallet_unfreeze', 'Wallet', 'WAL-2087', 'Owner found the phone and passed the identity check', 'approved', 2),
  approval('APR-85', 'payment_refund', 'Payment', 'PAY-40871', 'Goods were delivered, so no refund', 'rejected', 3),
];

export const enquiries = [
  ['Joseph Lado', 'joseph@example.com', '+211 922 555 119', 'business', 'I have three shops in Wau. Can my staff each have their own till?', 'new', 0.2],
  ['Akuol Deng', 'akuol@example.com', '+44 7700 900 214', 'diaspora', 'I live in London and send money to my mother every month. When can I start?', 'new', 0.9],
  ['Sister Agnes', 'agnes@example.com', '+211 912 555 330', 'schools', 'We run a primary school with 600 pupils. Can parents pay fees with BeelaPay?', 'new', 1.5],
  ['Emmanuel Pitia', 'emmanuel@example.com', '+211 927 555 408', 'agent', 'I want to become an agent in Gudele.', 'new', 2.4],
  ['Rita Kenyi', 'rita@example.com', '+211 921 555 512', 'card', 'Please add me to the Family Card list.', 'handled', 4],
].map(([name, email, phone, topic, message, status, days], i) => ({ id: `enq${i}`, name, email, phone, topic, message, status, createdAt: ago(days) }));

export const settings = {
  cardPriceMinor: { SSP: '708333', USD: '547' }, savingsInterestBps: { SSP: 300, USD: 300 }, nextMonthSavingsInterestBps: { SSP: 300, USD: 300 }, banksAreSamples: true, updatedAt: ago(1.1),
  banks: [['KCB', 'KCB Bank South Sudan'], ['EQUITY', 'Equity Bank South Sudan'], ['ECOBANK', 'Ecobank South Sudan'], ['IVORY', 'Ivory Bank'], ['KUSH', 'Kush Bank'], ['EDEN', 'Eden Commercial Bank']].map(([code, name]) => ({ code, name, active: true })),
};
export const providers = [
  { provider: 'bank_ssipss', mode: 'success', delayMs: 300, chargeMinor: { SSP: '150000', USD: '115' }, chargeIsSample: true, updatedAt: ago(8) },
  { provider: 'mobile_money_momo', mode: 'success', delayMs: 250, chargeMinor: { SSP: '60000', USD: '45' }, chargeIsSample: true, updatedAt: ago(8) },
  { provider: 'mobile_money_mgurush', mode: 'success', delayMs: 400, chargeMinor: { SSP: '50000', USD: '40' }, chargeIsSample: true, updatedAt: ago(8) },
];
export const batches = [
  { id: 'BATCH-14', source: 'bank_statement', providerName: 'bank_ssipss', fileName: 'bank-29-december.csv', status: 'completed', errorMessage: null, rowCount: 214, matchedCount: 211, unmatchedCount: 2, exceptionCount: 1, duplicateCount: 0, importedByUserId: 'STF-04', createdAt: ago(0.5) },
  { id: 'BATCH-13', source: 'provider_statement', providerName: 'mobile_money_momo', fileName: 'momo-28-december.csv', status: 'completed', errorMessage: null, rowCount: 388, matchedCount: 387, unmatchedCount: 0, exceptionCount: 0, duplicateCount: 1, importedByUserId: 'STF-04', createdAt: ago(1.5) },
];
export const records = [
  ['BNK-77120', 6000000, 'matched', 'Reference and amount', null], ['BNK-77121', 1250000, 'unmatched', null, 'No payment with this reference'], ['BNK-77134', 980000, 'exception', 'Reference only', 'The amounts differ by 1,000 SSP'], ['BNK-77140', 300000, 'unmatched', null, 'No payment with this reference'], ['MM-20981', 450000, 'duplicate', null, 'This row is in the file twice'], ['BNK-77119', 2200000, 'matched', 'Reference and amount', null],
].map(([externalReference, amount, status, rule, note], i) => ({ id: `REC-${i}`, batchId: i === 4 ? 'BATCH-13' : 'BATCH-14', source: 'bank_statement', providerName: i === 4 ? 'mobile_money_momo' : 'bank_ssipss', externalReference, amountMinor: String(amount), currency: 'SSP', valueDate: ago(1), description: '', status, matchedPaymentId: null, matchRuleApplied: rule, matchConfidence: null, matchNote: note, investigationNotes: [], resolution: null, createdAt: ago(0.5) }));
