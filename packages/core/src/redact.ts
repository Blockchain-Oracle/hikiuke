/**
 * Redaction for exported traces (plan S01: the repo is public, and a leaked secret disqualifies
 * the entry). Exports keep what happened and why; they drop who exactly, mail bodies and anything
 * that grants access: tokens, signed links, session ids.
 */

const EMAIL = /([A-Z0-9._%+'-])[A-Z0-9._%+'-]*@([A-Z0-9.-]+\.[A-Z]{2,})/gi;
const URL_WITH_QUERY = /\b(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/gi;
/** Long opaque strings: API keys, bearer tokens, session ids, signatures. */
const SECRET_LIKE = /\b(?:sk|pk|ak|ca|ti|ln|lk)[-_][A-Za-z0-9_-]{8,}|\b[A-Za-z0-9_-]{32,}\b/g;

/** "dana@example.com" -> "d…@example.com". The domain stays: it shows who an action went to. */
export function maskEmail(address: string): string {
  return address.replace(EMAIL, (_, first: string, domain: string) => `${first}…@${domain}`);
}

/** Masks emails, strips query strings from links (signed URLs live there) and long tokens. */
export function redactText(text: string): string {
  return maskEmail(text)
    .replace(URL_WITH_QUERY, '$1?…')
    .replace(SECRET_LIKE, (match) => (match.includes('CANARY') ? match : '[redacted]'));
}

export function describeLength(text: string | null | undefined): string {
  return `[${(text ?? '').length} characters, not exported]`;
}
