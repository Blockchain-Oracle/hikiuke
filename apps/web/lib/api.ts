/**
 * The JSON API every client calls (/api/v1). Works with the web cookie and with a bearer token
 * from the phone or desktop app. Every handler receives the signed-in user's id and nothing else
 * identifies whose data it touches.
 */

import 'server-only';

import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import { auth } from './auth.ts';

export interface ApiError {
  error: { code: string; message: string };
}

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json<ApiError>({ error: { code, message } }, { status });
}

type Handler<P> = (ctx: { userId: string; request: Request; params: P }) => Promise<Response>;

export function withUser<P = Record<string, never>>(handler: Handler<P>) {
  return async (request: Request, context: { params: Promise<P> }) => {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return apiError(401, 'signed_out', 'Sign in to continue.');
    return handler({ userId: session.user.id, request, params: await context.params });
  };
}

export async function readBody<T>(request: Request, schema: ZodType<T>) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success
    ? { ok: true as const, data: parsed.data }
    : { ok: false as const, response: apiError(400, 'bad_request', parsed.error.message) };
}
