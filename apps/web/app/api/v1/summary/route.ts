import { getSummary } from '@hikiuke/db/queries/summary';
import { NextResponse } from 'next/server';
import { withUser } from '@/lib/api';

export const GET = withUser(async ({ userId }) => NextResponse.json(await getSummary(userId)));
