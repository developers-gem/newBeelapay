#!/usr/bin/env node
/**
 * Minimal, dependency-light migration runner for the ledger PostgreSQL
 * database. Applies each .sql file in ../migrations in filename order,
 * tracked in a schema_migrations table so re-runs are safe.
 *
 * This is intentionally simple for the foundations phase. If/when the
 * project needs rollback support, branching migrations, etc., swapping in
 * node-pg-migrate or a similar tool is a drop-in replacement — the SQL files
 * themselves remain valid either way.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, '..', 'migrations');

const connectionString =
  process.env.LEDGER_DATABASE_URL ||
  'postgresql://beelapay:beelapay_dev_password@localhost:5432/beelapay_ledger';

async function main() {
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename    TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const applied = new Set(
      (await client.query('SELECT filename FROM schema_migrations')).rows.map((r) => r.filename),
    );

    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[migrate] skip (already applied): ${file}`);
        continue;
      }
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      console.log(`[migrate] applying: ${file}`);
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
    }

    console.log('[migrate] done.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('[migrate] failed:', err.message);
  process.exit(1);
});
