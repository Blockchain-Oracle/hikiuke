import { stopEverything } from '@hikiuke/db/queries/controls';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

export const POST = withUser(async ({ userId }) =>
  NextResponse.json(await stopEverything(userId, 'Stopped by you')),
);
