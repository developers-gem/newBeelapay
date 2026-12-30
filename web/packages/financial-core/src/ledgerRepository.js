import { accountTypeForCode } from './chartOfAccounts.js';

/**
 * Low-level, single-responsibility SQL operations against the ledger
 * database. Every function here takes an already-connected `client`
 * (a `pg.PoolClient` that the caller — postingService.js — has already
 * wrapped in `BEGIN`) so that a whole posting command is one atomic
 * database transaction; nothing in this file opens its own transaction.
 */

const LIABILITY_LIKE = new Set(['liability', 'revenue', 'equity']);

/**
 * Ids arrive as strings or as MongoDB ObjectIds. The PostgreSQL driver writes an
 * object as JSON, quote marks included, which would file the money under a wallet
 * that doesn't exist. So every id is turned into text before it reaches a query.
 */
export const idText = (id) => (id === null || id === undefined ? null : String(id));

/** The normal-balance-side signed delta a journal leg applies to an account's running balance. */
export function signedDelta(accountType, direction, amountMinorUnits) {
  const amount = typeof amountMinorUnits === 'bigint' ? amountMinorUnits : BigInt(amountMinorUnits);
  const creditIncreases = LIABILITY_LIKE.has(accountType);
  const isCredit = direction === 'credit';
  const increases = creditIncreases ? isCredit : !isCredit;
  return increases ? amount : -amount;
}

export async function getOrCreateAccount(client, { code, type, currency, ownerType, ownerId = null }) {
  const resolvedType = type || accountTypeForCode(code);
  const existing = await client.query('SELECT * FROM ledger_accounts WHERE code = $1', [code]);
  if (existing.rows[0]) return existing.rows[0];

  const inserted = await client.query(
    `INSERT INTO ledger_accounts (code, type, currency, owner_type, owner_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
     RETURNING *`,
    [code, resolvedType, currency, ownerType, idText(ownerId)],
  );
  return inserted.rows[0];
}

export async function getAccountByCode(client, code) {
  const result = await client.query('SELECT * FROM ledger_accounts WHERE code = $1', [code]);
  return result.rows[0] || null;
}

export async function getAccountById(client, id) {
  const result = await client.query('SELECT * FROM ledger_accounts WHERE id = $1', [id]);
  return result.rows[0] || null;
}

/** Locks (SELECT ... FOR UPDATE) the account row so concurrent postings against it serialize. */
export async function lockAccount(client, accountId) {
  const result = await client.query('SELECT * FROM ledger_accounts WHERE id = $1 FOR UPDATE', [accountId]);
  if (!result.rows[0]) throw new Error(`Ledger account ${accountId} not found`);
  return result.rows[0];
}

export async function findIdempotencyKey(client, key) {
  const result = await client.query('SELECT * FROM idempotency_keys WHERE key = $1', [key]);
  return result.rows[0] || null;
}

export async function reserveIdempotencyKey(client, { key, requestHash }) {
  // Relies on the PRIMARY KEY uniqueness constraint to atomically reject a
  // concurrent duplicate — this is what makes "prevent duplicate financial
  // postings" and "handle concurrent transaction requests safely" hold even
  // under a race, not just under sequential calls.
  await client.query(
    'INSERT INTO idempotency_keys (key, request_hash) VALUES ($1, $2)',
    [key, requestHash],
  );
}

export async function recordIdempotencyResponse(client, { key, transactionId, responseSnapshot }) {
  await client.query(
    'UPDATE idempotency_keys SET transaction_id = $2, response_snapshot = $3 WHERE key = $1',
    [key, transactionId, responseSnapshot],
  );
}

export async function insertTransaction(
  client,
  { type, idempotencyKey, correlationId, externalReference = null, reversesTransactionId = null, initiatedBy = null, metadata = null },
) {
  const result = await client.query(
    `INSERT INTO transactions
       (type, state, idempotency_key, correlation_id, external_reference, reverses_transaction_id, initiated_by, metadata)
     VALUES ($1, 'initiated', $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [type, idempotencyKey, correlationId, externalReference, reversesTransactionId, idText(initiatedBy), metadata],
  );
  return result.rows[0];
}

export async function insertJournalEntry(client, { transactionId, ledgerAccountId, direction, amountMinorUnits, currency }) {
  const result = await client.query(
    `INSERT INTO journal_entries (transaction_id, ledger_account_id, direction, amount_minor_units, currency)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [transactionId, ledgerAccountId, direction, amountMinorUnits.toString(), currency],
  );
  return result.rows[0];
}

/**
 * Flips a transaction to 'posted'. This is the statement that fires the
 * database's deferred balanced-books constraint trigger
 * (check_transaction_balanced, see migration 002) at COMMIT time — so an
 * unbalanced set of journal_entries is rejected by the database itself,
 * not only by the application-level check in postingService.js.
 */
export async function markTransactionPosted(client, transactionId) {
  const result = await client.query(
    `UPDATE transactions SET state = 'posted', posted_at = now() WHERE id = $1 RETURNING *`,
    [transactionId],
  );
  return result.rows[0];
}

export async function markTransactionState(client, transactionId, state) {
  const result = await client.query(
    'UPDATE transactions SET state = $2 WHERE id = $1 RETURNING *',
    [transactionId, state],
  );
  return result.rows[0];
}

export async function getTransaction(client, transactionId) {
  const result = await client.query('SELECT * FROM transactions WHERE id = $1', [transactionId]);
  return result.rows[0] || null;
}

/** Locks a transaction row, serializing concurrent reversals/refunds of the same original. */
export async function lockTransaction(client, transactionId) {
  const result = await client.query('SELECT * FROM transactions WHERE id = $1 FOR UPDATE', [transactionId]);
  return result.rows[0] || null;
}

/** Per account+direction totals of a transaction's own entries, and of every reversal/refund already posted against it. */
export async function sumOriginalAndCompensatingEntries(client, transactionId) {
  const result = await client.query(
    `SELECT la.code, je.direction, (t.id = $1) AS is_original, SUM(je.amount_minor_units) AS total
     FROM journal_entries je
     JOIN transactions t ON t.id = je.transaction_id
     JOIN ledger_accounts la ON la.id = je.ledger_account_id
     WHERE t.id = $1 OR t.reverses_transaction_id = $1
     GROUP BY la.code, je.direction, (t.id = $1)`,
    [transactionId],
  );
  return result.rows;
}

/**
 * What the payer has already been given back for a transaction. On an
 * idempotent retry, only counts what preceded the retried refund itself, so
 * the retry works out exactly the same legs as the first attempt.
 */
export async function sumPriorCompensation(client, { transactionId, payerAccountId, idempotencyKey }) {
  const result = await client.query(
    `SELECT COALESCE(SUM(je.amount_minor_units), 0) AS total
     FROM journal_entries je
     JOIN transactions t ON t.id = je.transaction_id
     WHERE t.reverses_transaction_id = $1 AND je.ledger_account_id = $2 AND je.direction = 'credit'
       AND t.created_at < COALESCE((SELECT created_at FROM transactions WHERE idempotency_key = $3), 'infinity')`,
    [transactionId, payerAccountId, idempotencyKey],
  );
  return BigInt(result.rows[0].total);
}

export async function getTransactionByIdempotencyKey(client, idempotencyKey) {
  const result = await client.query('SELECT * FROM transactions WHERE idempotency_key = $1', [idempotencyKey]);
  return result.rows[0] || null;
}

export async function listJournalEntriesForTransaction(client, transactionId) {
  const result = await client.query(
    'SELECT * FROM journal_entries WHERE transaction_id = $1 ORDER BY id ASC',
    [transactionId],
  );
  return result.rows;
}

/** Sums posted journal-entry amounts in one direction for an account since a given timestamp — used for daily/monthly spending-limit enforcement (walletLimits.js). */
export async function sumDirectionSince(client, ledgerAccountId, direction, sinceDate) {
  const result = await client.query(
    `SELECT COALESCE(SUM(je.amount_minor_units), 0) AS total
     FROM journal_entries je
     JOIN transactions t ON t.id = je.transaction_id
     WHERE je.ledger_account_id = $1 AND je.direction = $2 AND t.state = 'posted' AND je.created_at >= $3`,
    [ledgerAccountId, direction, sinceDate],
  );
  return BigInt(result.rows[0].total);
}

export async function listJournalEntriesForAccount(client, ledgerAccountId, { limit = 50, before = null } = {}) {
  const result = await client.query(
    `SELECT je.*, t.type AS transaction_type, t.metadata, t.state AS transaction_state, t.correlation_id, t.external_reference
     FROM journal_entries je
     JOIN transactions t ON t.id = je.transaction_id
     WHERE je.ledger_account_id = $1 ${before ? 'AND je.id < $3' : ''}
     ORDER BY je.id DESC
     LIMIT $2`,
    before ? [ledgerAccountId, limit, before] : [ledgerAccountId, limit],
  );
  return result.rows;
}

/** Total ever credited to an account by one type of transaction, e.g. interest. */
export async function sumCreditsOfType(client, ledgerAccountId, type) {
  const result = await client.query(
    `SELECT COALESCE(SUM(je.amount_minor_units), 0) AS total
     FROM journal_entries je JOIN transactions t ON t.id = je.transaction_id
     WHERE je.ledger_account_id = $1 AND je.direction = 'credit' AND t.type = $2`,
    [ledgerAccountId, type],
  );
  return BigInt(result.rows[0].total);
}

/** Credits minus debits before `from`, and then per UTC day until `to` (exclusive), days without entries left out. */
export async function netCreditsByDay(client, ledgerAccountId, from, to) {
  const result = await client.query(
    `SELECT CASE WHEN created_at < $2 THEN 'before' ELSE to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') END AS day,
            SUM(CASE direction WHEN 'credit' THEN amount_minor_units ELSE -amount_minor_units END) AS net
     FROM journal_entries
     WHERE ledger_account_id = $1 AND created_at < $3
     GROUP BY 1`,
    [ledgerAccountId, from, to],
  );
  return new Map(result.rows.map((row) => [row.day, BigInt(row.net)]));
}

/** Recomputes an account's balance from the full journal_entries history — the reconciliation source of truth. */
export async function computeLedgerBalanceFromJournal(client, ledgerAccountId, accountType) {
  const result = await client.query(
    `SELECT direction, SUM(amount_minor_units) AS total
     FROM journal_entries
     WHERE ledger_account_id = $1
     GROUP BY direction`,
    [ledgerAccountId],
  );
  let debit = 0n;
  let credit = 0n;
  for (const row of result.rows) {
    if (row.direction === 'debit') debit = BigInt(row.total);
    else credit = BigInt(row.total);
  }
  const creditIncreases = LIABILITY_LIKE.has(accountType);
  return creditIncreases ? credit - debit : debit - credit;
}

// ---------------------------------------------------------------------------
// wallet_balances cache (one row per customer/merchant wallet — internal
// chart-of-accounts accounts, e.g. SUSPENSE/CLEARING/REVENUE, are not
// customer-facing and do not get a cache row).
// ---------------------------------------------------------------------------

export async function upsertWalletBalanceCache(client, { walletId, currency, deltaMinorUnits = 0n }) {
  await client.query(
    `INSERT INTO wallet_balances (wallet_id, currency, ledger_minor_units, available_minor_units, pending_minor_units, held_minor_units, updated_at)
     VALUES ($1, $2, $3, $3, 0, 0, now())
     ON CONFLICT (wallet_id) DO UPDATE
       SET ledger_minor_units = wallet_balances.ledger_minor_units + EXCLUDED.ledger_minor_units,
           available_minor_units = (wallet_balances.ledger_minor_units + EXCLUDED.ledger_minor_units) - wallet_balances.held_minor_units,
           updated_at = now()`,
    [idText(walletId), currency, deltaMinorUnits.toString()],
  );
}

export async function setWalletHeldBalanceCache(client, { walletId, heldMinorUnits }) {
  await client.query(
    `UPDATE wallet_balances
       SET held_minor_units = $2,
           available_minor_units = ledger_minor_units - $2,
           updated_at = now()
     WHERE wallet_id = $1`,
    [idText(walletId), heldMinorUnits.toString()],
  );
}

export async function getWalletBalanceCache(client, walletId) {
  const result = await client.query('SELECT * FROM wallet_balances WHERE wallet_id = $1 FOR UPDATE', [idText(walletId)]);
  return result.rows[0] || null;
}

export async function readWalletBalanceCache(client, walletId) {
  const result = await client.query('SELECT * FROM wallet_balances WHERE wallet_id = $1', [idText(walletId)]);
  return result.rows[0] || null;
}

// ---------------------------------------------------------------------------
// Holds — see migration 003 for the table and the rationale.
// ---------------------------------------------------------------------------

export async function insertHold(client, { ledgerAccountId, amountMinorUnits, currency, reason, idempotencyKey = null, expiresAt = null }) {
  const result = await client.query(
    `INSERT INTO holds (ledger_account_id, amount_minor_units, currency, reason, idempotency_key, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [ledgerAccountId, amountMinorUnits.toString(), currency, reason, idempotencyKey, expiresAt],
  );
  return result.rows[0];
}

export async function getHold(client, holdId) {
  const result = await client.query('SELECT * FROM holds WHERE id = $1 FOR UPDATE', [holdId]);
  return result.rows[0] || null;
}

export async function resolveHold(client, holdId, status, { captureTransactionId = null } = {}) {
  const result = await client.query(
    `UPDATE holds SET status = $2, capture_transaction_id = $3, resolved_at = now() WHERE id = $1 RETURNING *`,
    [holdId, status, captureTransactionId],
  );
  return result.rows[0];
}

export async function sumActiveHolds(client, ledgerAccountId) {
  const result = await client.query(
    `SELECT COALESCE(SUM(amount_minor_units), 0) AS total FROM holds WHERE ledger_account_id = $1 AND status = 'active'`,
    [ledgerAccountId],
  );
  return BigInt(result.rows[0].total);
}

export async function listHoldsForAccount(client, ledgerAccountId, { status = 'active' } = {}) {
  const result = await client.query(
    'SELECT * FROM holds WHERE ledger_account_id = $1 AND status = $2 ORDER BY created_at DESC',
    [ledgerAccountId, status],
  );
  return result.rows;
}

export default {
  signedDelta,
  getOrCreateAccount,
  getAccountByCode,
  getAccountById,
  lockAccount,
  findIdempotencyKey,
  reserveIdempotencyKey,
  recordIdempotencyResponse,
  insertTransaction,
  insertJournalEntry,
  markTransactionPosted,
  markTransactionState,
  getTransaction,
  lockTransaction,
  sumOriginalAndCompensatingEntries,
  sumPriorCompensation,
  getTransactionByIdempotencyKey,
  listJournalEntriesForTransaction,
  listJournalEntriesForAccount,
  computeLedgerBalanceFromJournal,
  upsertWalletBalanceCache,
  setWalletHeldBalanceCache,
  getWalletBalanceCache,
  readWalletBalanceCache,
  insertHold,
  getHold,
  resolveHold,
  sumActiveHolds,
  listHoldsForAccount,
};
