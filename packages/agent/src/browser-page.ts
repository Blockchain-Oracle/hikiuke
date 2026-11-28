/**
 * Reading and locating things on a live page the way a person sees it: by role and visible name
 * (the accessibility tree), never by brittle CSS. Runs against a Solari browser over CDP.
 */

import type { Locator, Page } from 'playwright-core';
import { type ARIA_ROLES, isSecretField } from './browser-guards.ts';

const SNAPSHOT_MAX_CHARS = 14_000;
const MASK = '••••';

export type AriaRole = (typeof ARIA_ROLES)[number];

export interface FormField {
  readonly label: string;
  readonly value: string;
}

/** The page as the agent reads it: address, title and the accessibility tree. */
export async function describePage(page: Page): Promise<string> {
  const tree = await page.locator('body').ariaSnapshot();
  const trimmed =
    tree.length > SNAPSHOT_MAX_CHARS ? `${tree.slice(0, SNAPSHOT_MAX_CHARS)}\n… (cut)` : tree;
  return `URL: ${page.url()}\nTitle: ${await page.title()}\n\n${trimmed}`;
}

/** The element with this role and visible name; exact match first, then contains. */
export async function locate(page: Page, role: AriaRole, name: string): Promise<Locator | null> {
  const exact = page.getByRole(role, { name, exact: true });
  if ((await exact.count()) > 0) return exact.first();
  const loose = page.getByRole(role, { name });
  return (await loose.count()) > 0 ? loose.first() : null;
}

export async function fieldAttributes(target: Locator) {
  return target.evaluate((el) => {
    const input = el as HTMLInputElement;
    const labelled = input.labels?.[0]?.textContent?.trim() ?? el.getAttribute('aria-label');
    return {
      type: input.type ?? null,
      autocomplete: el.getAttribute('autocomplete'),
      name: el.getAttribute('name'),
      id: el.id || null,
      label: labelled,
    };
  });
}

/**
 * The values a form will send when this button is pressed, labelled as on screen. Secret-looking
 * fields are masked: the Receipt shows that they're filled, never what's in them.
 */
export async function formValues(button: Locator): Promise<FormField[]> {
  const raw = await button.evaluate((el) => {
    const scope: ParentNode = el.closest('form') ?? el.ownerDocument;
    const fields = Array.from(scope.querySelectorAll('input, select, textarea')) as Array<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >;
    return fields
      .filter((f) => {
        const type = (f as HTMLInputElement).type;
        return !['hidden', 'submit', 'button', 'reset', 'image'].includes(type) && !f.disabled;
      })
      .filter((f) => {
        const type = (f as HTMLInputElement).type;
        return (type !== 'checkbox' && type !== 'radio') || (f as HTMLInputElement).checked;
      })
      .map((f) => {
        const input = f as HTMLInputElement;
        const label =
          input.labels?.[0]?.textContent?.trim() ||
          f.getAttribute('aria-label') ||
          f.getAttribute('placeholder') ||
          f.getAttribute('name') ||
          f.id ||
          f.tagName.toLowerCase();
        const value =
          f instanceof HTMLSelectElement
            ? (f.selectedOptions[0]?.text ?? '')
            : input.type === 'checkbox' || input.type === 'radio'
              ? 'Yes'
              : f.value;
        return {
          label,
          value,
          type: input.type ?? null,
          autocomplete: f.getAttribute('autocomplete'),
          name: f.getAttribute('name'),
          id: f.id || null,
        };
      });
  });
  return raw
    .filter((f) => f.value !== '')
    .map((f) => ({ label: f.label, value: isSecretField(f) ? MASK : f.value.slice(0, 500) }));
}

/** Origin and path only: query strings change between loads without changing the page. */
export function samePage(a: string, b: string): boolean {
  const strip = (u: string) => {
    const url = new URL(u);
    return `${url.origin}${url.pathname.replace(/\/$/, '')}`;
  };
  try {
    return strip(a) === strip(b);
  } catch {
    return false;
  }
}
