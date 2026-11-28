import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const POOL_MAX_CONNECTIONS = 10;

/**
 * The pool connects lazily, so importing this module never needs a database (Next's build
 * analyses routes without one). Missing configuration is reported by the setup page and by the
 * worker and migrator at start-up.
 */
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: POOL_MAX_CONNECTIONS,
});

export function assertDatabaseConfigured(): void {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }
}

export const db = drizzle(pool, { schema });

export type Database = typeof db;
