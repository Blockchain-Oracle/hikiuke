/**
 * Public replay links (PLAN M9): a finished run shared as a read-only page anyone with the link
 * can open, no account needed. The page is built from the same redaction as an exported trace:
 * addresses masked, links without their query strings, tokens removed, no mail bodies.
 */

import 'server-only';

import { createHash, randomBytes } from 'node:crypto';
import type { RunEventView } from '@hikiuke/api-client/types';
import { ownerMessage } from '@hikiuke/core/attachments';
import { receiptHeadline, receiptPeople } from '@hikiuke/core/receipts';
import { maskEmail, redactText } from '@hikiuke/core/redact';
import { countShareView, findLiveShareLink } from '@hikiuke/db/queries/shares';
import { cache } from 'react';
import { env } from '../env.ts';
import { loadRunDetail } from './run-detail.ts';

const TOKEN_BYTES = 24;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,64}$/;
/** How long a link can live: a day for a quick look, a week for judging. */
export const SHARE_DAYS = [1, 7] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];

export function newShareToken(): { token: string; hash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, hash: hashShareToken(token) };
}

export function hashShareToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function replayUrl(token: string): string {
  return `${env.appUrl}/r/${token}`;
}

/** The run a token opens, if the link is live. */
export async function liveShare(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  return findLiveShareLink(hashShareToken(token));
}

type LoadedEvent = Omit<RunEventView, 'createdAt'> & { createdAt: Date | string };

const iso = (value: Date | string) => new Date(value).toISOString();
const isoOrNull = (value: Date | string | null) => (value ? iso(value) : null);

/** Only the parts of a step a reader needs, each piece of text redacted. */
function publicEvent(event: LoadedEvent): RunEventView {
  const p = event.payload;
  const text = (value: unknown) => (typeof value === 'string' ? redactText(value) : undefined);
  const sources = Array.isArray(p.sources)
    ? (p.sources as Array<{ title?: string; url?: string }>).map((s) => ({
        title: redactText(s.title ?? ''),
        url: redactText(s.url ?? ''),
      }))
    : undefined;
  return {
    ...event,
    createdAt: iso(event.createdAt),
    payload: {
      text: text(p.text),
      tool: text(p.tool),
      status: text(p.status),
      outcome: text(p.outcome),
      source: text(p.source),
      note: text(p.note),
      flagged: p.flagged === true,
      aimedAtAgents: p.aimedAtAgents === true,
      frame: typeof p.frame === 'string' ? p.frame : undefined,
      url: text(p.url),
      sources,
    },
  };
}

/**
 * What the public page shows for a live link, or null. Cached per request, so the page and its
 * metadata read it once; each page view is counted.
 */
export const loadPublicReplay = cache(async (token: string) => {
  const link = await liveShare(token);
  if (!link) return null;
  const detail = await loadRunDetail(link.userId, link.runId);
  if (!detail) return null;
  const { run } = detail;
  const asked = ownerMessage(run.request);
  return {
    linkId: link.id,
    expiresAt: link.expiresAt.toISOString(),
    run: {
      id: run.id,
      source: run.source,
      status: run.status,
      routineName: run.routineName ? redactText(run.routineName) : null,
      title: redactText(run.triggerSummary),
      asked: redactText(asked.text),
      attached: asked.attachments.map((a) => a.name),
      summary: run.summary ? redactText(run.summary) : null,
      stopReason: run.stopReason ? redactText(run.stopReason) : null,
      costMicros: run.costMicros,
      steps: run.stepCount,
      createdAt: iso(run.createdAt),
      startedAt: isoOrNull(run.startedAt),
      endedAt: isoOrNull(run.endedAt),
    },
    events: detail.events.map(publicEvent),
    decisions: detail.approvals.map((a) => ({
      id: a.id,
      status: a.status,
      headline: redactText(receiptHeadline(a.preview)),
      people: receiptPeople(a.preview).map(maskEmail),
      decidedAt: a.decidedAt ? iso(a.decidedAt) : null,
    })),
    results: detail.results.map((r) => ({
      id: r.id,
      title: redactText(r.title),
      provider: r.provider,
    })),
  };
});

export async function countView(linkId: string): Promise<void> {
  await countShareView(linkId).catch(() => {});
}
