import pg from 'pg';
import { PgBoss } from 'pg-boss';

const globalState = globalThis[Symbol.for('hikiuke.database')] ??= {};
export const pool = globalState.pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
export const REVIEW_QUEUE = 'review-pr';
export const PUSH_QUEUE = 'notify-owner';
export async function queue() {
  if (!globalState.boss) {
    globalState.boss = (async () => {
      const boss = new PgBoss({ connectionString: process.env.DATABASE_URL, max: 3 });
      boss.on('error', error => console.error('Queue error:', error.message));
      await boss.start();
      for (const name of [REVIEW_QUEUE, PUSH_QUEUE]) await boss.createQueue(name);
      return boss;
    })().catch(error => { delete globalState.boss; throw error; });
  }
  return globalState.boss;
}
export async function enqueue(client, name, data, options = {}) {
  const boss = await queue();
  return boss.send(name, data, {retryLimit: 3, retryDelay: 5, retryBackoff: true, ...options,
    db: {executeSql: (sql, values) => client.query(sql, values)}});
}
