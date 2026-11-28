/**
 * Applies pending migrations. Runs at container start; the advisory lock stops the web and worker
 * containers from migrating at the same time.
 */

import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { assertDatabaseConfigured, db, pool } from './client.ts';

const MIGRATION_LOCK_KEY = 74_201_128;

assertDatabaseConfigured();
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

const client = await pool.connect();
try {
  await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
  await migrate(db, { migrationsFolder });
  console.log('Database is up to date.');
} finally {
  await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
  client.release();
  await pool.end();
}
