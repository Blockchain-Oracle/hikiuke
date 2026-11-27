import {readFile} from 'node:fs/promises';
import {getMigrations} from 'better-auth/db/migration';
import {auth} from '../packages/core/auth.mjs';
import {pool,transaction} from '../packages/core/db.mjs';
await transaction(async client => {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('hikiuke-migrations'))");
  const migration = await getMigrations(auth.options);
  await migration.runMigrations();
  await client.query(await readFile(new URL('../packages/core/schema.sql',import.meta.url),'utf8'));
});
await pool.end();
console.log('Hikiuke database ready');
