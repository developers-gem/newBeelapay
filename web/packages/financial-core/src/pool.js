import pg from 'pg';

/**
 * Shared PostgreSQL connection pool for the ledger database. Only the
 * Ledger Posting Service (to be implemented post-TDR-001-approval) should
 * import this — per TDR-001, no other service holds a ledger DB credential.
 */
let pool;

export function getLedgerPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString:
        process.env.LEDGER_DATABASE_URL ||
        'postgresql://beelapay:beelapay_dev_password@localhost:5432/beelapay_ledger',
      max: Number(process.env.LEDGER_DB_POOL_MAX || 10),
    });
  }
  return pool;
}

export async function closeLedgerPool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
