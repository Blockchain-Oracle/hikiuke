/**
 * Everything Hikiuke connects to. "account" providers are the user's own (connected through
 * Composio or our GitHub App); "provided" ones are Hikiuke's infrastructure, never the user's.
 */

export const ACCOUNT_PROVIDERS = [
  'gmail',
  'googlecalendar',
  'googledrive',
  'github',
  'slack',
] as const;
export type AccountProvider = (typeof ACCOUNT_PROVIDERS)[number];

export const PROVIDED_SERVICES = ['solari', 'keenable', 'treg', 'graphify'] as const;
export type ProvidedService = (typeof PROVIDED_SERVICES)[number];

export const PROVIDER_NAME: Record<AccountProvider | ProvidedService, string> = {
  gmail: 'Gmail',
  googlecalendar: 'Google Calendar',
  googledrive: 'Google Drive',
  github: 'GitHub',
  slack: 'Slack',
  solari: 'Solari',
  keenable: 'Keenable',
  treg: 'Treg',
  graphify: 'Graphify',
};

/** One line on what each connection lets Hikiuke do, shown before the user consents. */
export const PROVIDER_PURPOSE: Record<AccountProvider, string> = {
  gmail: 'Read new mail, draft replies, and send them when you allow it.',
  googlecalendar: 'Check when you are free and book or move events when you allow it.',
  googledrive: 'Find the documents a job needs and file what it produces.',
  github: 'Review pull requests and diagnose failed builds in the repos you choose.',
  slack: 'Notice when you are mentioned and post first responses when you allow it.',
};

export const SERVICE_PURPOSE: Record<ProvidedService, string> = {
  solari: 'Hosted browsers, desktops and sandboxes the agent works in.',
  keenable: 'Web search and page reading.',
  treg: 'Fares, prices and other live data.',
  graphify: 'A map of what a code change affects.',
};

export const CONNECTION_STATUSES = ['pending', 'active', 'expired', 'revoked', 'failed'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];
