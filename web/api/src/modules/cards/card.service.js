import { Card } from '../../models/card.model.js';
import { User } from '../../models/user.model.js';
import { FamilyMember } from '../../models/familyMember.model.js';
import { Payment } from '../../models/payment.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { DEFAULT_LIMITS } from '../../config/countryConfig.js';
import { KYC_STATUS } from '../../constants/status.js';
import { FAMILY_MEMBER_ROLE, FAMILY_MEMBER_STATUS } from '../../constants/finance.js';
import { CARD_TYPE, CARD_PRODUCTS, CARD_STATUS, CARD_FROZEN_BY, CARD_FREEZE_RANK } from '../../constants/cards.js';
import { NOTIFICATION_TYPE } from '../../constants/payments.js';
import { cardIssuer } from '../../services/cardIssuer/index.js';
import * as pinService from '../auth/pin.service.js';
import * as notificationService from '../notifications/notification.service.js';
import { serializePayment } from '../payments/payment.service.js';
import { quoteOneTimeFee } from '../payments/oneTimeFee.js';
import { getCardPriceMinor } from '../settings/settings.service.js';
import { findPriceSource, chargeCardPrice, isPaidFor } from './cardPrice.js';
import { listFundingSources, resolveFunding, isFamilyMaster } from './cardFunding.js';

const PRODUCT_NAME = Object.fromEntries(CARD_PRODUCTS.map((p) => [p.type, p.name]));

export function serializeCard(card, viewerId = null) {
  return {
    id: card.id,
    type: card.type,
    productName: PRODUCT_NAME[card.type],
    holderUserId: String(card.holderUserId),
    isHolder: viewerId ? String(card.holderUserId) === String(viewerId) : false,
    sourceId: String(card.sourceId),
    currency: card.currency,
    nameOnCard: card.nameOnCard,
    businessName: card.businessName ?? null,
    last4: card.last4,
    expiryMonth: card.expiryMonth,
    expiryYear: card.expiryYear,
    status: card.status,
    frozenBy: card.frozenBy ?? null,
    closeReason: card.closeReason ?? null,
    dailyLimitMinor: card.dailyLimitMinor,
    monthlyLimitMinor: card.monthlyLimitMinor,
    priceMinor: card.priceMinor || '0',
    createdAt: card.createdAt,
    activatedAt: card.activatedAt,
    closedAt: card.closedAt,
  };
}

/** The four cards, and which of them this customer can order today. */
export async function listProducts(actor) {
  const [user, priceMinor, sources, cards] = await Promise.all([
    User.findById(actor.sub),
    getCardPriceMinor(),
    listFundingSources(actor.sub),
    Card.find({ holderUserId: actor.sub, open: true }),
  ]);
  const taken = new Set(cards.map((c) => `${c.sourceId}:${c.currency}`));
  const products = CARD_PRODUCTS.map((product) => ({
    ...product,
    sources: sources[product.type].filter((s) => !taken.has(`${s.sourceId}:${s.currency}`)),
  }));
  return {
    identityVerified: user?.kycStatus === KYC_STATUS.APPROVED,
    sandbox: cardIssuer.isSandbox,
    // Charged once, when the card is ordered.
    priceMinor,
    // A card purchase can be the customer's first payment, so they see this before ordering.
    oneTimeFeeMinor: { SSP: await quoteOneTimeFee(actor.sub, 'SSP'), USD: await quoteOneTimeFee(actor.sub, 'USD') },
    products,
  };
}

/** The customer's own cards, plus their family's cards if they hold the family's master account. */
export async function listCards(actor) {
  const mastered = await FamilyMember.find({ userId: actor.sub, role: FAMILY_MEMBER_ROLE.MASTER, status: FAMILY_MEMBER_STATUS.ACTIVE });
  const [own, family] = await Promise.all([
    Card.find({ holderUserId: actor.sub }).sort({ createdAt: -1 }),
    mastered.length ? Card.find({ familyId: { $in: mastered.map((m) => m.familyId) } }).sort({ createdAt: -1 }) : [],
  ]);
  return [...own, ...family.filter((c) => String(c.holderUserId) !== String(actor.sub))].map((c) => serializeCard(c, actor.sub));
}

async function audit(action, card, ctx, after = {}) {
  await recordAudit({
    actor: ctx.actor,
    action: `card.${action}`,
    entityType: 'Card',
    entityId: card.id,
    correlationId: ctx.correlationId,
    after: { type: card.type, status: card.status, last4: card.last4, ...after },
    ipAddress: ctx.ipAddress,
  });
}

export async function orderCard({ type, sourceId, currency, priceMinor, pin }, ctx) {
  const user = await User.findById(ctx.actor.sub);
  if (user?.kycStatus !== KYC_STATUS.APPROVED) {
    throw ApiError.conflict('Please verify your identity before ordering a card', { code: 'IDENTITY_NOT_VERIFIED' });
  }
  const holding = { type, sourceId, currency, holderUserId: user.id };
  const funding = await resolveFunding(holding);
  const { wallet, merchant, familyId = null } = funding;
  const duplicate = () => ApiError.conflict('You already have a card for this. Close it first if you need a new one.', { code: 'CARD_ALREADY_EXISTS' });
  if (await Card.findOne({ holderUserId: user.id, sourceId, currency, open: true })) throw duplicate();

  const price = (await getCardPriceMinor())[currency] || '0';
  // The customer must have agreed to this exact price.
  if (price !== (priceMinor ?? '0')) throw ApiError.conflict('The price of this card has changed. Please check it and order again.', { code: 'CARD_PRICE_CHANGED', priceMinor: price });
  const priceSource = price === '0' ? null : await findPriceSource(holding, funding);

  await pinService.verifyPin(user.id, pin, ctx);

  // Savings are for saving: an Anaya Card can't spend until the adult sets an allowance.
  const startingLimit = (defaults) => (type === CARD_TYPE.ANAYA ? '0' : defaults[currency].toString());
  const issued = await cardIssuer.issueCard({ type, currency, holderUserId: user.id });
  let card;
  try {
    card = await Card.create({
      type,
      holderUserId: user.id,
      sourceId,
      familyId,
      currency,
      nameOnCard: type === CARD_TYPE.ANAYA ? wallet.savings.childName : user.legalName,
      businessName: merchant?.businessName || null,
      ...issued,
      status: CARD_STATUS.ISSUED,
      open: true,
      frozenBy: null,
      activatedAt: null,
      closedAt: null,
      closeReason: null,
      priceMinor: price,
      dailyLimitMinor: startingLimit(DEFAULT_LIMITS.defaultDailyLimitMinor),
      monthlyLimitMinor: startingLimit(DEFAULT_LIMITS.defaultMonthlyLimitMinor),
    });
  } catch (err) {
    if (err.code === 11000) throw duplicate(); // two orders at once
    throw err;
  }
  try {
    await chargeCardPrice(card, priceSource, ctx);
  } catch (err) {
    // Not paid, so no card. After any other failure the card stays, and activating it settles the price.
    if (err instanceof ApiError) {
      await Card.deleteOne({ _id: card.id });
      await cardIssuer.setCardStatus(issued.issuerCardToken, CARD_STATUS.CLOSED);
    }
    throw err;
  }
  await audit('ordered', card, ctx, { priceMinor: price });
  return serializeCard(card, user.id);
}

/** Loads a card the caller may act on. Anyone else gets "not found", so card ids can't be probed. */
async function loadCardFor(cardId, actor, { holderOnly = false } = {}) {
  const card = await Card.findById(cardId);
  const isHolder = card && String(card.holderUserId) === String(actor.sub);
  const isMaster = card && !holderOnly && (await isFamilyMaster(card.familyId, actor.sub));
  if (!isHolder && !isMaster) throw ApiError.notFound('Card not found');
  return { card, level: isMaster ? CARD_FROZEN_BY.FAMILY_MASTER : CARD_FROZEN_BY.HOLDER };
}

/** Tells the holder about a change someone else made to their card. */
async function notifyHolder(card, ctx, body) {
  if (String(card.holderUserId) === String(ctx.actor.sub)) return;
  await notificationService.notify({
    userId: card.holderUserId,
    type: NOTIFICATION_TYPE.CARD_UPDATED,
    title: PRODUCT_NAME[card.type],
    body: `Your card ending ${card.last4} ${body}`,
  });
}

export async function activateCard(cardId, { pin }, ctx) {
  const { card } = await loadCardFor(cardId, ctx.actor, { holderOnly: true });
  if (card.status !== CARD_STATUS.ISSUED) throw ApiError.conflict(`This card is already ${card.status}`);
  await pinService.verifyPin(ctx.actor.sub, pin, ctx);
  // Normally paid when ordered. This covers an order that was cut short before the price was taken.
  if (!(await isPaidFor(card))) await chargeCardPrice(card, await findPriceSource(card, await resolveFunding(card)), ctx);
  card.status = CARD_STATUS.ACTIVE;
  card.activatedAt = new Date();
  await card.save();
  await cardIssuer.setCardStatus(card.issuerCardToken, card.status);
  await audit('activated', card, ctx);
  return serializeCard(card, ctx.actor.sub);
}

async function applyFreeze(card, level, ctx) {
  // A higher level may take over an existing freeze, so the holder can't then lift it.
  const takesOver = card.status === CARD_STATUS.FROZEN && CARD_FREEZE_RANK[level] > CARD_FREEZE_RANK[card.frozenBy];
  if (card.status !== CARD_STATUS.ACTIVE && !takesOver) throw ApiError.conflict(`This card is ${card.status}, so it can't be frozen`);
  card.status = CARD_STATUS.FROZEN;
  card.frozenBy = level;
  await card.save();
  await cardIssuer.setCardStatus(card.issuerCardToken, card.status);
  await audit('frozen', card, ctx, { frozenBy: level });
  await notifyHolder(card, ctx, 'was frozen. It cannot be used until it is unfrozen.');
}

async function applyUnfreeze(card, level, ctx) {
  if (card.status !== CARD_STATUS.FROZEN) throw ApiError.conflict('This card is not frozen');
  if (CARD_FREEZE_RANK[level] < CARD_FREEZE_RANK[card.frozenBy]) {
    throw ApiError.forbidden(
      card.frozenBy === CARD_FROZEN_BY.ADMIN
        ? 'This card was frozen by BeelaPay. Please contact support.'
        : 'This card was frozen by the family master account holder. Only they can unfreeze it.',
    );
  }
  card.status = CARD_STATUS.ACTIVE;
  card.frozenBy = null;
  await card.save();
  await cardIssuer.setCardStatus(card.issuerCardToken, card.status);
  await audit('unfrozen', card, ctx);
  await notifyHolder(card, ctx, 'was unfrozen and can be used again.');
}

async function applyClose(card, reason, ctx) {
  if (card.status === CARD_STATUS.CLOSED) throw ApiError.conflict('This card is already closed');
  card.status = CARD_STATUS.CLOSED;
  card.open = false;
  card.closedAt = new Date();
  card.closeReason = reason;
  await card.save();
  await cardIssuer.setCardStatus(card.issuerCardToken, card.status);
  await audit('closed', card, ctx, { reason });
  await notifyHolder(card, ctx, 'was closed and can no longer be used.');
}

/** No PIN on purpose: stopping a lost card must be as quick as possible. */
export async function freezeCard(cardId, ctx) {
  const { card, level } = await loadCardFor(cardId, ctx.actor);
  await applyFreeze(card, level, ctx);
  return serializeCard(card, ctx.actor.sub);
}

export async function unfreezeCard(cardId, ctx) {
  const { card, level } = await loadCardFor(cardId, ctx.actor);
  await applyUnfreeze(card, level, ctx);
  return serializeCard(card, ctx.actor.sub);
}

export async function closeCard(cardId, { reason }, ctx) {
  const { card } = await loadCardFor(cardId, ctx.actor);
  await applyClose(card, reason, ctx);
  return serializeCard(card, ctx.actor.sub);
}

export async function setLimits(cardId, { dailyLimitMinor, monthlyLimitMinor, pin }, ctx) {
  const { card } = await loadCardFor(cardId, ctx.actor, { holderOnly: true });
  if (card.status === CARD_STATUS.CLOSED) throw ApiError.conflict('This card is closed');
  if (BigInt(dailyLimitMinor) > BigInt(monthlyLimitMinor)) throw ApiError.badRequest("The daily limit can't be more than the monthly limit");
  await pinService.verifyPin(ctx.actor.sub, pin, ctx);
  const before = { dailyLimitMinor: card.dailyLimitMinor, monthlyLimitMinor: card.monthlyLimitMinor };
  card.dailyLimitMinor = dailyLimitMinor;
  card.monthlyLimitMinor = monthlyLimitMinor;
  await card.save();
  await audit('limits_changed', card, ctx, { before, dailyLimitMinor, monthlyLimitMinor });
  return serializeCard(card, ctx.actor.sub);
}

/** For the holder, and for a family's master: a Family Card spends shared money. */
export async function listCardPayments(cardId, actor) {
  const { card } = await loadCardFor(cardId, actor);
  return (await Payment.find({ cardId: card.id }).sort({ createdAt: -1 }).limit(50)).map(serializePayment);
}

// --- Staff -----------------------------------------------------------------

export async function adminListCards({ type, status, limit = 100 } = {}) {
  const cards = await Card.find({ ...(type && { type }), ...(status && { status }) }).sort({ createdAt: -1 }).limit(limit);
  return cards.map((c) => serializeCard(c));
}

async function loadCardOr404(cardId) {
  const card = await Card.findById(cardId);
  if (!card) throw ApiError.notFound('Card not found');
  return card;
}

export async function adminSetCardStatus(cardId, { action, reason }, ctx) {
  const card = await loadCardOr404(cardId);
  if (action === 'freeze') await applyFreeze(card, CARD_FROZEN_BY.ADMIN, ctx);
  else if (action === 'unfreeze') await applyUnfreeze(card, CARD_FROZEN_BY.ADMIN, ctx);
  else await applyClose(card, reason || 'not_needed', ctx);
  return serializeCard(card);
}
