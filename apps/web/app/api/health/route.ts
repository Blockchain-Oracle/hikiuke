import { pool } from '@hikiuke/db/client';
import { NextResponse } from 'next/server';

/** Liveness for Docker and Coolify: the app is up and can reach its database. */
export async function GET() {
  try {
    await pool.query('select 1');
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, reason: 'database_unreachable' }, { status: 503 });
  }
}
