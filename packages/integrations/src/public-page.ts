/**
 * Fetches a public web page's HTML from our own server, so the hidden-text check can see the
 * markup a page reader throws away. Guarded like any server-side fetch of a URL someone else chose:
 * http(s) on the standard ports only, public addresses only (checked as the connection is made, so
 * a DNS answer can't change after the check), three redirects, ten seconds, 1.5 MB, HTML only.
 * Anything outside that returns null, and reading carries on without the check.
 */

import { type LookupAddress, lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
/** Other ports on a self-hosted server's own public address can reach private services. */
const ALLOWED_PORTS = new Set(['', '80', '443']);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const USER_AGENT = 'Mozilla/5.0 (compatible; Hikiuke page check)';

const PRIVATE_V4: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];
/**
 * NAT64 can point back at private IPv4 addresses. IPv4-mapped addresses (::ffff:127.0.0.1) need
 * no rule here: BlockList checks them against the IPv4 rules above, and a ::ffff:0:0/96 rule would
 * block every IPv4 address.
 */
const PRIVATE_V6: ReadonlyArray<readonly [string, number]> = [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

const blocked = new BlockList();
for (const [network, prefix] of PRIVATE_V4) blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of PRIVATE_V6) blocked.addSubnet(network, prefix, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) return !blocked.check(address, 'ipv6');
  return false;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/** DNS lookup that refuses any answer pointing somewhere private. */
const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  const done = callback as unknown as LookupCallback;
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, '');
    const list = addresses as LookupAddress[];
    if (list.length === 0 || list.some((a) => !isPublicAddress(a.address))) {
      return done(
        Object.assign(new Error(`${hostname} is not a public address`), { code: 'EPRIVATE' }),
        '',
      );
    }
    const first = list[0] as LookupAddress;
    if (options.all) return done(null, list);
    done(null, first.address, first.family);
  });
};

interface Hop {
  readonly status: number;
  readonly location: string | null;
  readonly html: string | null;
}

function allowed(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (!ALLOWED_PORTS.has(url.port) || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return isIP(host) === 0 || isPublicAddress(host);
}

function getOnce(url: URL, signal: AbortSignal): Promise<Hop> {
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.get(
      url,
      {
        lookup: publicOnlyLookup,
        signal,
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (REDIRECT_STATUSES.has(status)) {
          response.resume();
          return resolve({ status, location: response.headers.location ?? null, html: null });
        }
        const type = response.headers['content-type'] ?? '';
        if (status !== 200 || !/html/i.test(type)) {
          response.resume();
          return resolve({ status, location: null, html: null });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          chunks.push(chunk);
          if (size >= MAX_BYTES) response.destroy();
        });
        const finish = () =>
          resolve({ status, location: null, html: Buffer.concat(chunks).toString('utf8') });
        response.on('end', finish);
        response.on('close', finish);
        response.on('error', reject);
      },
    );
    request.on('error', reject);
  });
}

/** The page's raw HTML, or null when it isn't a public HTML page we may fetch. */
export async function fetchPublicHtml(
  address: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    let url = new URL(address);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!allowed(url)) return null;
      const result = await getOnce(url, combined);
      if (!result.location) return result.html;
      url = new URL(result.location, url);
    }
  } catch {
    // Unreachable, private, too slow or malformed: reading carries on without the check.
  }
  return null;
}
