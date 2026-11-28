/**
 * TanStack Query keys. Every key starts with the user id, so a cache can never show one
 * account's data to another after switching accounts on the same device.
 */

export const queryKeys = {
  all: (userId: string) => [userId] as const,
  summary: (userId: string) => [userId, 'summary'] as const,
  runs: (userId: string) => [userId, 'runs'] as const,
  run: (userId: string, runId: string) => [userId, 'run', runId] as const,
  needsYou: (userId: string) => [userId, 'needs-you'] as const,
};
