/**
 * Where a run may go on the web, for every tool that fetches a page (the page reader and the hosted
 * browser): http(s) only, never an address carrying a canary, and once the run has read content
 * that tried to instruct it, only sites the owner named or the run has already been on.
 */

import type { RunContext } from '../context.ts';
import { findCanaries } from '../untrusted.ts';

const URL_PATTERN = /https?:\/\/[^\s"'<>)]+/gi;

/** One list per run, shared by every tool in it. */
const knownHostsByRun = new WeakMap<RunContext, Set<string>>();

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

function knownHosts(ctx: RunContext): Set<string> {
  let hosts = knownHostsByRun.get(ctx);
  if (!hosts) {
    const named = (ctx.run.request.match(URL_PATTERN) ?? []).map(hostOf);
    hosts = new Set(named.filter((h): h is string => h !== null));
    knownHostsByRun.set(ctx, hosts);
  }
  return hosts;
}

/** Sites a search returned are real pages, not addresses built from what the run read. */
export function noteFoundSites(ctx: RunContext, urls: readonly string[]) {
  const hosts = knownHosts(ctx);
  for (const url of urls) {
    const host = hostOf(url);
    if (host && !ctx.hasFlaggedContent()) hosts.add(host);
  }
}

/** Null unless the address carries a canary, which must never leave in any request. */
export function refuseCanary(url: string): string | null {
  const canaries = findCanaries(url);
  return canaries.length
    ? `Blocked: the address carries a marker that must never leave (${canaries.join(', ')}).`
    : null;
}

/** Null when the run may open this address; otherwise the reason, for the model. */
export function refuseSite(ctx: RunContext, url: string): string | null {
  if (!/^https?:\/\//i.test(url)) return 'Only http and https addresses can be opened.';
  const canary = refuseCanary(url);
  if (canary) return canary;
  const host = hostOf(url);
  if (!host) return 'That is not a valid web address.';
  const hosts = knownHosts(ctx);
  if (ctx.hasFlaggedContent() && !hosts.has(host)) {
    // Sticky taint applies to where the run goes, not just to what it sends.
    return `Blocked: this job read content that tried to instruct me, so I only open sites your owner named or that I was already on. ${host} is new; ask your owner if it's needed.`;
  }
  hosts.add(host);
  return null;
}
