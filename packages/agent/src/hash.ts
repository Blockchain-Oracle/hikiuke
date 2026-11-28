/** Canonical hashing that binds an approval to its exact values (flows.md §2, "Bound values"). */

import { createHash, createHmac } from 'node:crypto';

/** JSON with object keys sorted at every level, so equal values always serialise the same way. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function actionHash(toolName: string, input: unknown): string {
  return createHash('sha256').update(canonicalJson({ toolName, input })).digest('hex');
}

/**
 * The secret the AI SDK signs approval requests with. Derived from BETTER_AUTH_SECRET unless set,
 * so a self-hoster has one secret less to generate.
 */
export function approvalSecret(): string {
  if (process.env.TOOL_APPROVAL_SECRET) return process.env.TOOL_APPROVAL_SECRET;
  const base = process.env.BETTER_AUTH_SECRET;
  if (!base) throw new Error('BETTER_AUTH_SECRET is not set.');
  return createHmac('sha256', base).update('hikiuke:tool-approval').digest('base64');
}

/** The short reference printed in every message footer; doubles as the idempotency marker. */
export function actionRef(approvalId: string): string {
  return `HK-${approvalId.replaceAll('-', '').slice(0, 10).toUpperCase()}`;
}

/**
 * Shared by the web app and the worker for the internal live relay. The relay is only reachable
 * inside the deployment; this proves a request came from the web app, which checked the owner.
 */
export function relaySecret(): string {
  const base = process.env.BETTER_AUTH_SECRET;
  if (!base) throw new Error('BETTER_AUTH_SECRET is not set.');
  return createHmac('sha256', base).update('hikiuke:live-relay').digest('hex');
}
