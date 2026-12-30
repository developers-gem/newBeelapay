import { postJournal } from '@beelapay/financial-core';
import {
  walletAccountCode,
  suspenseFxConversionAccountCode,
  feeRevenueAccountCode,
} from '@beelapay/financial-core/src/chartOfAccounts.js';
import {
  toMinorUnits,
  parseDecimalToFraction,
  multiplyFractions,
  floorFraction,
  fractionToDecimalString,
  CURRENCY_PRECISION,
} from '@beelapay/financial-core/src/money.js';
import { FxRate } from '../../models/fxRate.model.js';
import { FxQuote } from '../../models/fxQuote.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import { getFxRateProvider } from '../../services/fxRateProvider/index.js';
import { assertCurrencyActive } from '../../config/countryConfig.js';
import {
  FX_QUOTE_STATUS,
  FX_QUOTE_VALIDITY_SECONDS,
  FX_LOCKED_QUOTE_VALIDITY_SECONDS,
  FX_RATE_STALE_AFTER_SECONDS,
  FX_DEFAULT_SPREAD_BPS,
  WALLET_STATUS,
} from '../../constants/finance.js';
import { FX_FEE_MINOR } from '../../config/fees.js';
import * as walletService from '../wallet/wallet.service.js';
import * as familyAuthz from '../family/familyAuthorization.js';

function serializeQuote(quote) {
  return {
    id: quote.id,
    sourceCurrency: quote.sourceCurrency,
    targetCurrency: quote.targetCurrency,
    sourceAmountMinor: quote.sourceAmountMinor,
    midRate: quote.midRate,
    spreadBps: quote.spreadBps,
    effectiveRate: quote.effectiveRate,
    feeMinor: quote.feeMinor,
    targetAmountMinor: quote.targetAmountMinor,
    status: quote.status,
    expiresAt: quote.expiresAt,
    lockedUntil: quote.lockedUntil,
  };
}

/** Fetches (and persists) a rate record, reusing one already-fresh record rather than hammering the provider on every quote request. Stale-rate protection: a record past its validUntil is never reused — a fresh one is always fetched instead. */
async function getFreshRateRecord(baseCurrency, quoteCurrency) {
  const existing = await FxRate.findOne({ baseCurrency, quoteCurrency }).sort({ fetchedAt: -1 });
  if (existing && existing.validUntil > new Date()) {
    return existing;
  }
  const provider = getFxRateProvider();
  const midRate = await provider.getMidRate(baseCurrency, quoteCurrency);
  return FxRate.create({
    baseCurrency,
    quoteCurrency,
    midRate,
    source: provider.sourceName,
    fetchedAt: new Date(),
    validUntil: new Date(Date.now() + FX_RATE_STALE_AFTER_SECONDS * 1000),
  });
}

export async function createQuote({ sourceCurrency, targetCurrency, sourceAmountMinor }, ctx) {
  assertCurrencyActive(sourceCurrency);
  assertCurrencyActive(targetCurrency);
  if (sourceCurrency === targetCurrency) throw ApiError.badRequest('Source and target currency must differ');

  const rateRecord = await getFreshRateRecord(sourceCurrency, targetCurrency);
  // Re-assert freshness at the moment of use, not just at fetch time — a
  // record could have been reused from cache moments before it expired.
  if (rateRecord.validUntil < new Date()) {
    throw ApiError.conflict('FX rate is stale; please request a new quote', { code: 'STALE_RATE' });
  }

  const sourceAmount = BigInt(sourceAmountMinor);
  const feeMinor = BigInt(FX_FEE_MINOR[sourceCurrency] ?? '0');
  if (sourceAmount <= feeMinor) {
    throw ApiError.badRequest('Source amount must exceed the conversion fee');
  }
  const netSourceMinor = sourceAmount - feeMinor;

  const midFraction = parseDecimalToFraction(rateRecord.midRate);
  const spreadFraction = { numerator: BigInt(10000 - FX_DEFAULT_SPREAD_BPS), denominator: 10000n };
  const effectiveFraction = multiplyFractions(midFraction, spreadFraction);

  const sourcePrecision = CURRENCY_PRECISION[sourceCurrency];
  const targetPrecision = CURRENCY_PRECISION[targetCurrency];
  const precisionScale = 10n ** BigInt(targetPrecision - sourcePrecision >= 0 ? targetPrecision - sourcePrecision : 0);
  const inversePrecisionScale = 10n ** BigInt(sourcePrecision - targetPrecision >= 0 ? sourcePrecision - targetPrecision : 0);

  const targetAmountMinor = floorFraction({
    numerator: netSourceMinor * effectiveFraction.numerator * precisionScale,
    denominator: effectiveFraction.denominator * inversePrecisionScale,
  });

  if (targetAmountMinor <= 0n) throw ApiError.badRequest('Converted amount would be zero or negative');

  const quote = await FxQuote.create({
    userId: ctx.actor.sub,
    rateRecordId: rateRecord.id,
    sourceCurrency,
    targetCurrency,
    sourceAmountMinor: sourceAmount.toString(),
    midRate: rateRecord.midRate,
    spreadBps: FX_DEFAULT_SPREAD_BPS,
    effectiveRate: fractionToDecimalString(effectiveFraction, 6),
    feeMinor: feeMinor.toString(),
    targetAmountMinor: targetAmountMinor.toString(),
    status: FX_QUOTE_STATUS.ACTIVE,
    expiresAt: new Date(Date.now() + FX_QUOTE_VALIDITY_SECONDS * 1000),
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'fx.quote.created',
    entityType: 'FxQuote',
    entityId: quote.id,
    correlationId: ctx.correlationId,
    after: serializeQuote(quote),
  });

  return serializeQuote(quote);
}

export async function lockQuote(quoteId, ctx) {
  const quote = await FxQuote.findOne({ _id: quoteId, userId: ctx.actor.sub });
  if (!quote) throw ApiError.notFound('Quote not found');
  if (quote.status !== FX_QUOTE_STATUS.ACTIVE) throw ApiError.conflict(`Quote is "${quote.status}", not active`);
  if (quote.expiresAt < new Date()) {
    quote.status = FX_QUOTE_STATUS.EXPIRED;
    await quote.save();
    throw ApiError.conflict('Quote has expired');
  }

  quote.status = FX_QUOTE_STATUS.LOCKED;
  quote.lockedAt = new Date();
  quote.lockedUntil = new Date(Date.now() + FX_LOCKED_QUOTE_VALIDITY_SECONDS * 1000);
  quote.expiresAt = quote.lockedUntil;
  await quote.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'fx.quote.locked',
    entityType: 'FxQuote',
    entityId: quote.id,
    correlationId: ctx.correlationId,
    after: serializeQuote(quote),
  });

  return serializeQuote(quote);
}

async function assertWalletAccess(wallet, actor, permission) {
  if (wallet.ownerType === 'user') {
    if (String(wallet.ownerUserId) !== String(actor.sub)) throw ApiError.forbidden('You do not have access to this wallet');
    return;
  }
  await familyAuthz.assertFamilyMembership(wallet.familyId, actor.sub, { requirePermission: permission });
}

/**
 * Executes a quote (manual conversion) as a single balanced, multi-currency
 * ledger posting with two per-currency-balanced leg groups — see
 * documentation/04_Financial_Ledger_Design.md Section 4 for the canonical
 * pattern this follows (fee leg + suspense conversion legs). The quote's
 * `targetAmountMinor` is the number actually credited, no matter what the
 * live rate does between quoting and execution — that guarantee is the
 * entire point of a locked quote.
 */
export async function convertQuote({ quoteId, sourceWalletId, targetWalletId, idempotencyKey }, ctx) {
  if (!idempotencyKey) throw ApiError.badRequest('An Idempotency-Key header is required for money-moving requests');

  const quote = await FxQuote.findOne({ _id: quoteId, userId: ctx.actor.sub });
  if (!quote) throw ApiError.notFound('Quote not found');
  if (![FX_QUOTE_STATUS.ACTIVE, FX_QUOTE_STATUS.LOCKED].includes(quote.status)) {
    throw ApiError.conflict(`Quote is "${quote.status}" and cannot be converted`);
  }
  if (quote.expiresAt < new Date()) {
    quote.status = FX_QUOTE_STATUS.EXPIRED;
    await quote.save();
    throw ApiError.conflict('Quote has expired; request a new one');
  }

  const [sourceWallet, targetWallet] = await Promise.all([
    walletService.loadWalletOr404(sourceWalletId),
    walletService.loadWalletOr404(targetWalletId),
  ]);
  if (sourceWallet.currency !== quote.sourceCurrency) throw ApiError.badRequest('Source wallet currency does not match the quote');
  if (targetWallet.currency !== quote.targetCurrency) throw ApiError.badRequest('Target wallet currency does not match the quote');

  await assertWalletAccess(sourceWallet, ctx.actor, 'initiate_transaction');
  await assertWalletAccess(targetWallet, ctx.actor, 'view');

  for (const [label, wallet] of [['Source', sourceWallet], ['Target', targetWallet]]) {
    if (wallet.status !== WALLET_STATUS.ACTIVE) throw ApiError.conflict(`${label} wallet is ${wallet.status}, not active`);
  }

  const sourceAmountMinor = BigInt(quote.sourceAmountMinor);
  const feeMinor = BigInt(quote.feeMinor);
  const netSourceMinor = sourceAmountMinor - feeMinor;
  const targetAmountMinor = BigInt(quote.targetAmountMinor);

  const result = await postJournal({
    type: 'fx',
    idempotencyKey,
    correlationId: ctx.correlationId,
    initiatedBy: String(ctx.actor.sub),
    metadata: {
      quoteId: quote.id,
      midRate: quote.midRate,
      effectiveRate: quote.effectiveRate,
      spreadBps: quote.spreadBps,
    },
    legs: [
      {
        accountCode: walletAccountCode(sourceWallet.id, sourceWallet.currency),
        currency: sourceWallet.currency,
        ownerType: 'customer',
        ownerId: sourceWallet.id,
        direction: 'debit',
        amountMinorUnits: sourceAmountMinor,
        walletId: sourceWallet.id,
        requireSufficientFunds: true,
      },
      {
        accountCode: suspenseFxConversionAccountCode(sourceWallet.currency),
        currency: sourceWallet.currency,
        ownerType: 'internal',
        direction: 'credit',
        amountMinorUnits: netSourceMinor,
      },
      // The ledger refuses zero-amount legs, so there is no fee leg when there is no fee.
      ...(feeMinor > 0n
        ? [
            {
              accountCode: feeRevenueAccountCode('fx', sourceWallet.currency),
              currency: sourceWallet.currency,
              ownerType: 'internal',
              direction: 'credit',
              amountMinorUnits: feeMinor,
            },
          ]
        : []),
      {
        accountCode: suspenseFxConversionAccountCode(targetWallet.currency),
        currency: targetWallet.currency,
        ownerType: 'internal',
        direction: 'debit',
        amountMinorUnits: targetAmountMinor,
      },
      {
        accountCode: walletAccountCode(targetWallet.id, targetWallet.currency),
        currency: targetWallet.currency,
        ownerType: 'customer',
        ownerId: targetWallet.id,
        direction: 'credit',
        amountMinorUnits: targetAmountMinor,
        walletId: targetWallet.id,
      },
    ],
  });

  quote.status = FX_QUOTE_STATUS.CONSUMED;
  quote.consumedAt = new Date();
  quote.ledgerTransactionId = result.transaction.id;
  await quote.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'fx.quote.converted',
    entityType: 'Transaction',
    entityId: result.transaction.id,
    correlationId: ctx.correlationId,
    after: { quoteId: quote.id, sourceWalletId, targetWalletId },
  });

  return {
    transactionId: result.transaction.id,
    state: result.transaction.state,
    quote: serializeQuote(quote),
  };
}

export async function getRate(baseCurrency, quoteCurrency) {
  assertCurrencyActive(baseCurrency);
  assertCurrencyActive(quoteCurrency);
  const record = await getFreshRateRecord(baseCurrency, quoteCurrency);
  return {
    baseCurrency,
    quoteCurrency,
    midRate: record.midRate,
    source: record.source,
    fetchedAt: record.fetchedAt,
    validUntil: record.validUntil,
  };
}

export { toMinorUnits };

export default { createQuote, lockQuote, convertQuote, getRate };
