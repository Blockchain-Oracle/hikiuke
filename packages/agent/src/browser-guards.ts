/**
 * Guards for driving web pages, enforced in code (plan S03). A click that submits, pays, sends or
 * deletes must go through an approval; secrets are never typed; what we type is canary-checked.
 */

/** Words on buttons that commit something to the outside world. */
const COMMITTING =
  /\b(submit|send|pay|purchase|buy|place (my )?order|order now|checkout|check out|complete (order|purchase)|confirm|delete|remove( account)?|book|reserve|subscribe|sign up|register|transfer|donate|post|publish|apply|accept)\b/i;

/** Fields Hikiuke never types into: the owner does those after Take over. */
const SECRET_FIELD =
  /pass(word|code)?|pin\b|card|cvv|cvc|cc-|security code|one[- ]?time|otp|2fa|verification code/i;

export function isCommittingTarget(name: string): boolean {
  return COMMITTING.test(name);
}

export function isSecretField(attributes: {
  type?: string | null;
  autocomplete?: string | null;
  name?: string | null;
  id?: string | null;
  label?: string | null;
}): boolean {
  if (attributes.type === 'password') return true;
  if (attributes.autocomplete && /cc-|one-time-code|password/i.test(attributes.autocomplete))
    return true;
  return [attributes.name, attributes.id, attributes.label].some((v) =>
    Boolean(v && SECRET_FIELD.test(v)),
  );
}

export const ARIA_ROLES = [
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'checkbox',
  'radio',
  'tab',
  'menuitem',
  'option',
  'switch',
  'spinbutton',
] as const;
