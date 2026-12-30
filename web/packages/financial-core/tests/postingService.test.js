import { randomUUID } from 'node:crypto';
import { describe, it, expect, afterAll } from 'vitest';
import { getLedgerPool, closeLedgerPool } from '../src/pool.js';
import { walletAccountCode, suspenseBankFundingAccountCode } from '../src/chartOfAccounts.js';
import {
  toMinorUnits,
  fromMinorUnits,
  CURRENCY_PRECISION,
  parseDecimalToFraction,
  multiplyFractions,
  floorFraction,
  fractionToDecimalString,
} from '../src/money.js';
import {
  postJournal,
  reverseTransaction,
  refundTransaction,
  placeHold,
  releaseHold,
  captureHold,
  getWalletBalances,
  ensureWalletBalanceRow,
  getTransactionWithEntries,
  getOrCreateAccount,
  reconcileAccount,
} from '../src/postingService.js';
import { InsufficientFundsError, UnbalancedPostingError, IdempotencyConflictError, AlreadyCompensatedError } from '../src/errors.js';

process.env.LEDGER_DATABASE_URL =
  process.env.LEDGER_DATABASE_URL || 'postgresql://beelapay:beelapay_dev_password@localhost:5432/beelapay_ledger';

const CCY = 'SSP';

/** Creates a fresh test wallet (a unique owner id) with its wallet_balances cache row ready, and funds it from an internal cash account. */
async function createFundedWallet(amountDecimal) {
  const walletId = `test-wallet-${randomUUID()}`;
  await ensureWalletBalanceRow(walletId, CCY);
  if (amountDecimal && amountDecimal !== '0') {
    await postJournal({
      type: 'payment',
      idempotencyKey: `fund-${randomUUID()}`,
      correlationId: `fund-${randomUUID()}`,
      legs: [
        {
          accountCode: suspenseBankFundingAccountCode(CCY),
          currency: CCY,
          ownerType: 'internal',
          direction: 'debit',
          amountMinorUnits: toMinorUnits(amountDecimal, CCY),
        },
        {
          accountCode: walletAccountCode(walletId, CCY),
          currency: CCY,
          ownerType: 'customer',
          ownerId: walletId,
          direction: 'credit',
          amountMinorUnits: toMinorUnits(amountDecimal, CCY),
          walletId,
        },
      ],
    });
  }
  return walletId;
}

async function spendLeg(walletId, amountDecimal) {
  return {
    accountCode: walletAccountCode(walletId, CCY),
    currency: CCY,
    ownerType: 'customer',
    ownerId: walletId,
    direction: 'debit',
    amountMinorUnits: toMinorUnits(amountDecimal, CCY),
    walletId,
    requireSufficientFunds: true,
  };
}

function creditLeg(walletId, amountDecimal) {
  return {
    accountCode: walletAccountCode(walletId, CCY),
    currency: CCY,
    ownerType: 'customer',
    ownerId: walletId,
    direction: 'credit',
    amountMinorUnits: toMinorUnits(amountDecimal, CCY),
    walletId,
  };
}

describe('financial-core posting service (real PostgreSQL ledger)', () => {
  afterAll(async () => {
    await closeLedgerPool();
  });

  it('posts a balanced two-leg transfer and updates both wallet caches', async () => {
    const a = await createFundedWallet('1000.00');
    const b = await createFundedWallet('0');

    const result = await postJournal({
      type: 'transfer',
      idempotencyKey: `transfer-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(a, '250.00'), creditLeg(b, '250.00')],
    });

    expect(result.transaction.state).toBe('posted');
    expect(result.journalEntries).toHaveLength(2);

    const balanceA = await getWalletBalances(a);
    const balanceB = await getWalletBalances(b);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('750.00');
    expect(fromMinorUnits(balanceB.ledgerMinorUnits, CCY)).toBe('250.00');
  });

  it('rejects an unbalanced posting before touching the database', async () => {
    const a = await createFundedWallet('100.00');
    const b = await createFundedWallet('0');

    await expect(
      postJournal({
        type: 'transfer',
        idempotencyKey: `unbalanced-${randomUUID()}`,
        correlationId: `corr-${randomUUID()}`,
        legs: [
          { ...(await spendLeg(a, '50.00')) },
          { ...creditLeg(b, '49.00') },
        ],
      }),
    ).rejects.toBeInstanceOf(UnbalancedPostingError);

    // Atomicity / "failed transaction" check: nothing was persisted.
    const balanceA = await getWalletBalances(a);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('100.00');
  });

  it('validates available funds before debiting and rejects insufficient-funds attempts', async () => {
    const a = await createFundedWallet('10.00');
    const b = await createFundedWallet('0');

    await expect(
      postJournal({
        type: 'transfer',
        idempotencyKey: `insufficient-${randomUUID()}`,
        correlationId: `corr-${randomUUID()}`,
        legs: [await spendLeg(a, '20.00'), creditLeg(b, '20.00')],
      }),
    ).rejects.toBeInstanceOf(InsufficientFundsError);

    const balanceA = await getWalletBalances(a);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('10.00');
  });

  it('is idempotent: replaying the same key+request returns the original result without double-posting', async () => {
    const a = await createFundedWallet('500.00');
    const b = await createFundedWallet('0');
    const idempotencyKey = `idem-${randomUUID()}`;
    const correlationId = `corr-${randomUUID()}`;
    const legs = [await spendLeg(a, '100.00'), creditLeg(b, '100.00')];

    const first = await postJournal({ type: 'transfer', idempotencyKey, correlationId, legs });
    const second = await postJournal({ type: 'transfer', idempotencyKey, correlationId, legs });

    expect(second.transaction.id).toBe(first.transaction.id);

    const balanceA = await getWalletBalances(a);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('400.00'); // only debited once, not twice
  });

  it('rejects idempotency-key reuse for a different request as a conflict', async () => {
    const a = await createFundedWallet('500.00');
    const b = await createFundedWallet('0');
    const idempotencyKey = `idem-conflict-${randomUUID()}`;

    await postJournal({
      type: 'transfer',
      idempotencyKey,
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(a, '10.00'), creditLeg(b, '10.00')],
    });

    await expect(
      postJournal({
        type: 'transfer',
        idempotencyKey, // same key
        correlationId: `corr-${randomUUID()}`,
        legs: [await spendLeg(a, '20.00'), creditLeg(b, '20.00')], // different amount => different request hash
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it('handles concurrent debit requests against the same wallet safely (only affordable ones succeed)', async () => {
    const a = await createFundedWallet('100.00');
    const b = await createFundedWallet('0');

    // Two concurrent debits of 60 against a 100 balance: only one can succeed.
    const attempts = [1, 2].map(async (n) =>
      postJournal({
        type: 'transfer',
        idempotencyKey: `concurrent-${randomUUID()}-${n}`,
        correlationId: `corr-${randomUUID()}`,
        legs: [{ ...(await spendLeg(a, '60.00')) }, { ...creditLeg(b, '60.00') }],
      }).then(
        () => ({ status: 'fulfilled' }),
        (err) => ({ status: 'rejected', err }),
      ),
    );

    const results = await Promise.all(attempts);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].err).toBeInstanceOf(InsufficientFundsError);

    const balanceA = await getWalletBalances(a);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('40.00');
  });

  // Production-readiness audit (QA/security pass): the existing idempotency
  // tests retry the SAME key sequentially (second call only begins once the
  // first has already committed). That proves replay-safety but not
  // concurrency-safety. A real client retry (e.g. a mobile app re-submitting
  // after a timeout while the original request is still in flight) can land
  // both requests on the server at genuinely the same time. This test fires
  // two truly concurrent postJournal calls sharing one idempotency key and
  // asserts the unique-constraint-backed idempotency guarantee holds even
  // under a real race — not just toward sequential replays — and that the
  // wallet is debited exactly once, never twice.
  it('is safe against two truly concurrent requests sharing the same idempotency key (no double-posting)', async () => {
    const a = await createFundedWallet('100.00');
    const b = await createFundedWallet('0');
    const sharedKey = `concurrent-same-key-${randomUUID()}`;
    const sharedCorrelationId = `corr-${randomUUID()}`;

    const attempt = async () =>
      postJournal({
        type: 'transfer',
        idempotencyKey: sharedKey,
        correlationId: sharedCorrelationId,
        legs: [await spendLeg(a, '30.00'), creditLeg(b, '30.00')],
      }).then(
        (result) => ({ status: 'fulfilled', result }),
        (err) => ({ status: 'rejected', err }),
      );

    const [first, second] = await Promise.all([attempt(), attempt()]);
    const outcomes = [first, second];

    // Both calls must resolve without error: either both return the same
    // settled transaction (the idempotent-replay path), or one of them is
    // rejected with IdempotencyConflictError because it raced the other
    // while it was still mid-flight — either is a correct, non-double-
    // posting outcome; a silent double debit is the only failure mode.
    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    for (const r of rejected) {
      expect(r.err).toBeInstanceOf(IdempotencyConflictError);
    }
    if (fulfilled.length === 2) {
      expect(fulfilled[0].result.transaction.id).toBe(fulfilled[1].result.transaction.id);
    }

    // The definitive check: the money moved exactly once, never twice.
    const balanceA = await getWalletBalances(a);
    const balanceB = await getWalletBalances(b);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('70.00');
    expect(fromMinorUnits(balanceB.ledgerMinorUnits, CCY)).toBe('30.00');
  });

  it('reverses a posted transaction with a compensating entry, leaving the original journal rows untouched', async () => {
    const a = await createFundedWallet('300.00');
    const b = await createFundedWallet('0');

    const original = await postJournal({
      type: 'transfer',
      idempotencyKey: `rev-orig-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(a, '120.00'), creditLeg(b, '120.00')],
    });

    const reversal = await reverseTransaction({
      transactionId: original.transaction.id,
      idempotencyKey: `rev-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      reason: 'test reversal',
    });

    expect(reversal.transaction.type).toBe('reversal');
    expect(reversal.transaction.reverses_transaction_id).toBe(original.transaction.id);

    const balanceA = await getWalletBalances(a);
    const balanceB = await getWalletBalances(b);
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('300.00'); // back to original
    expect(fromMinorUnits(balanceB.ledgerMinorUnits, CCY)).toBe('0.00');

    const originalWithEntries = await getTransactionWithEntries(original.transaction.id);
    expect(originalWithEntries.journalEntries).toHaveLength(2); // untouched, not deleted/edited
  });

  it('refunds a transaction, optionally partially, as a first-class refund transaction', async () => {
    const a = await createFundedWallet('0');
    const b = await createFundedWallet('200.00'); // b is the "merchant" paid by a's purchase

    const payment = await postJournal({
      type: 'payment',
      idempotencyKey: `refund-orig-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(b, '150.00'), creditLeg(a, '150.00')],
    });

    const refund = await refundTransaction({
      transactionId: payment.transaction.id,
      amountMinorUnits: toMinorUnits('60.00', CCY),
      idempotencyKey: `refund-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      reason: 'partial refund test',
    });

    expect(refund.transaction.type).toBe('refund');

    const balanceA = await getWalletBalances(a);
    const balanceB = await getWalletBalances(b);
    // a received 150, refunded 60 back out => net +90
    expect(fromMinorUnits(balanceA.ledgerMinorUnits, CCY)).toBe('90.00');
    // b paid 150, got 60 back => net -90 from the original 200
    expect(fromMinorUnits(balanceB.ledgerMinorUnits, CCY)).toBe('110.00');
  });

  it('never compensates more than the original moved, across refunds, reversals and concurrent attempts', async () => {
    const a = await createFundedWallet('0');
    const b = await createFundedWallet('500.00');
    const payment = await postJournal({
      type: 'payment',
      idempotencyKey: randomUUID(),
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(b, '150.00'), creditLeg(a, '150.00')],
    });
    const compensate = (fn, extra = {}) =>
      fn({ transactionId: payment.transaction.id, idempotencyKey: randomUUID(), correlationId: `corr-${randomUUID()}`, reason: 'test', ...extra });

    await compensate(refundTransaction, { amountMinorUnits: toMinorUnits('60.00', CCY) });
    await expect(compensate(reverseTransaction)).rejects.toThrow(AlreadyCompensatedError);

    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () => compensate(refundTransaction, { amountMinorUnits: toMinorUnits('90.00', CCY) })),
    );
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(fromMinorUnits((await getWalletBalances(b)).ledgerMinorUnits, CCY)).toBe('500.00');
    expect(fromMinorUnits((await getWalletBalances(a)).ledgerMinorUnits, CCY)).toBe('0.00');
  });

  it('splits partial refunds of a payment with a fee leg proportionally, always balancing', async () => {
    const payer = await createFundedWallet('100.00');
    const creditInternal = (code, amount) => ({ accountCode: code, currency: CCY, ownerType: 'internal', direction: 'credit', amountMinorUnits: amount });
    const payout = await postJournal({
      type: 'payment',
      idempotencyKey: randomUUID(),
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(payer, '100.00'), creditInternal('SUSPENSE:TEST_PAYOUT:SSP', 9000n), creditInternal('REVENUE:FEES:test:SSP', 1000n)],
    });
    const refund = (amountMinorUnits) =>
      refundTransaction({ transactionId: payout.transaction.id, amountMinorUnits, idempotencyKey: randomUUID(), correlationId: `corr-${randomUUID()}`, reason: 'test' });

    await refund(3333n); // does not divide evenly: 333 fee, 3000 principal

    const retryable = {
      transactionId: payout.transaction.id, amountMinorUnits: 3333n, idempotencyKey: randomUUID(), correlationId: `corr-${randomUUID()}`, reason: 'test',
    };
    const first = await refundTransaction(retryable);
    await refund(3334n); // the rest, to the last minor unit
    const retried = await refundTransaction(retryable); // a late retry replays, rather than recomputing different legs
    expect(retried.transaction.id).toBe(first.transaction.id);
    expect(fromMinorUnits((await getWalletBalances(payer)).ledgerMinorUnits, CCY)).toBe('100.00');
  });

  it('holds reduce available balance without posting a journal entry, and release restores it', async () => {
    const a = await createFundedWallet('100.00');
    const account = await getOrCreateAccount({
      code: walletAccountCode(a, CCY),
      type: 'liability',
      currency: CCY,
      ownerType: 'customer',
      ownerId: a,
    });

    const hold = await placeHold({
      accountCode: walletAccountCode(a, CCY),
      currency: CCY,
      ownerType: 'customer',
      ownerId: a,
      walletId: a,
      amountMinorUnits: toMinorUnits('40.00', CCY),
      reason: 'test hold',
    });
    expect(hold.status).toBe('active');

    let balance = await getWalletBalances(a);
    expect(fromMinorUnits(balance.ledgerMinorUnits, CCY)).toBe('100.00'); // ledger unaffected
    expect(fromMinorUnits(balance.availableMinorUnits, CCY)).toBe('60.00'); // available reduced

    // Can't debit more than what's available (ledger - held), even though the ledger balance alone would allow it.
    const b = await createFundedWallet('0');
    await expect(
      postJournal({
        type: 'transfer',
        idempotencyKey: `hold-blocks-${randomUUID()}`,
        correlationId: `corr-${randomUUID()}`,
        legs: [await spendLeg(a, '80.00'), creditLeg(b, '80.00')],
      }),
    ).rejects.toBeInstanceOf(InsufficientFundsError);

    await releaseHold({ holdId: hold.id, walletId: a });
    balance = await getWalletBalances(a);
    expect(fromMinorUnits(balance.availableMinorUnits, CCY)).toBe('100.00');
    expect(account.type).toBe('liability');
  });

  it('never uses floating point: money.js round-trips exact decimal strings through BigInt minor units', async () => {
    expect(toMinorUnits('1250.50', 'SSP')).toBe(125050n);
    expect(fromMinorUnits(125050n, 'SSP')).toBe('1250.50');
    // A value that is famously lossy in IEEE-754 (0.1 + 0.2 !== 0.3) round-trips exactly as integers.
    expect(toMinorUnits('0.10', 'USD') + toMinorUnits('0.20', 'USD')).toBe(toMinorUnits('0.30', 'USD'));
    expect(() => toMinorUnits('1.005', 'USD')).toThrow(); // more decimal places than USD's precision
    expect(CURRENCY_PRECISION.SSP).toBe(2);
  });

  it('applies an exact-decimal FX rate/spread without floating point (money.js fraction helpers)', () => {
    // 100.00 USD converted at mid-rate 1300.00 (USD->SSP) with a 1% spread shaved off.
    const amountMinor = toMinorUnits('100.00', 'USD'); // 10000n
    const midRate = parseDecimalToFraction('1300.00');
    const spread = { numerator: 9900n, denominator: 10000n }; // 1% off the mid rate
    const effectiveRate = multiplyFractions(midRate, spread);
    // amount (USD minor) * effectiveRate * 10^SSP_precision / 10^USD_precision, both precisions are 2 here so they cancel.
    const targetMinor = floorFraction({
      numerator: amountMinor * effectiveRate.numerator,
      denominator: effectiveRate.denominator,
    });
    // 100 * 1300 * 0.99 = 128,700.00 SSP exactly.
    expect(fromMinorUnits(targetMinor, 'SSP')).toBe('128700.00');
    expect(fractionToDecimalString(effectiveRate, 4)).toBe('1287.0000');
  });

  it('enforces append-only journal entries at the database level (audit integrity)', async () => {
    const a = await createFundedWallet('50.00');
    const b = await createFundedWallet('0');
    const result = await postJournal({
      type: 'transfer',
      idempotencyKey: `audit-${randomUUID()}`,
      correlationId: `corr-${randomUUID()}`,
      legs: [await spendLeg(a, '10.00'), creditLeg(b, '10.00')],
    });

    const pool = getLedgerPool();
    const entryId = result.journalEntries[0].id;

    await expect(
      pool.query('UPDATE journal_entries SET amount_minor_units = 999999 WHERE id = $1', [entryId]),
    ).rejects.toThrow();

    await expect(pool.query('DELETE FROM journal_entries WHERE id = $1', [entryId])).rejects.toThrow();
  });

  it('supports periodic reconciliation by recomputing a balance from the immutable journal history', async () => {
    const a = await createFundedWallet('123.45');
    const account = await getOrCreateAccount({
      code: walletAccountCode(a, CCY),
      type: 'liability',
      currency: CCY,
      ownerType: 'customer',
      ownerId: a,
    });

    const report = await reconcileAccount(account.id, { walletId: a });
    expect(fromMinorUnits(report.recomputedLedgerMinorUnits, CCY)).toBe('123.45');
    expect(report.matches).toBe(true);
  });

  it('files money under the same wallet when the id is a database object, not text', async () => {
    const id = await createFundedWallet('100.00');
    // What Mongoose passes: an object that prints as the id, and becomes "id" as JSON.
    const objectId = { toString: () => id, toJSON: () => id };
    const leg = { accountCode: walletAccountCode(id, CCY), accountType: 'liability', currency: CCY, ownerType: 'customer', ownerId: objectId, walletId: objectId };
    const amountMinorUnits = toMinorUnits('60.00', CCY);
    const pay = (requireSufficientFunds) => ({
      type: 'payment',
      idempotencyKey: `object-id-${randomUUID()}`,
      correlationId: randomUUID(),
      initiatedBy: objectId,
      legs: [
        { ...leg, direction: 'debit', amountMinorUnits, requireSufficientFunds },
        { accountCode: suspenseBankFundingAccountCode(CCY), currency: CCY, ownerType: 'internal', direction: 'credit', amountMinorUnits },
      ],
    });

    const hold = await placeHold({ ...leg, amountMinorUnits, reason: 'payout' });
    expect((await getWalletBalances(id)).availableMinorUnits).toBe(toMinorUnits('40.00', CCY));
    const { transaction } = await captureHold({ holdId: hold.id, walletId: objectId, postingCommand: pay(false) });
    expect(transaction.initiated_by).toBe(id);

    const after = await getWalletBalances(id);
    expect([after.ledgerMinorUnits, after.availableMinorUnits, after.heldMinorUnits]).toEqual([toMinorUnits('40.00', CCY), toMinorUnits('40.00', CCY), 0n]);
    await expect(postJournal(pay(true))).rejects.toThrow(InsufficientFundsError);
  });
});
