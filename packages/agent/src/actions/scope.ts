/** Who an action may reach: the people already involved, plus the owner's allowed list. */

/** An address is allowed if it is listed exactly, or its domain is listed as "@domain". */
export function isAllowedAddress(address: string, allowed: readonly string[]): boolean {
  const lower = address.toLowerCase();
  const domain = lower.slice(lower.indexOf('@'));
  return allowed.includes(lower) || allowed.includes(domain);
}

const ADDRESS_PATTERN = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Addresses the owner wrote themselves (their request is their own words, so it counts). */
export function addressesIn(text: string): string[] {
  return (text.match(ADDRESS_PATTERN) ?? []).map((a) => a.toLowerCase());
}

export function outOfScope(people: readonly string[], scope: readonly string[]): string[] {
  return people.map((p) => p.toLowerCase()).filter((p) => !isAllowedAddress(p, scope));
}
