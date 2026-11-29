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
  connections: (userId: string) => [userId, 'connections'] as const,
  recipients: (userId: string) => [userId, 'recipients'] as const,
  routines: (userId: string) => [userId, 'routines'] as const,
  inboxRoutine: (userId: string) => [userId, 'routines', 'inbox'] as const,
  githubRoutine: (userId: string, path: string) => [userId, 'routines', path] as const,
  authority: (userId: string) => [userId, 'authority'] as const,
  threads: (userId: string) => [userId, 'threads'] as const,
  archivedThreads: (userId: string) => [userId, 'threads', 'archived'] as const,
  thread: (userId: string, threadId: string) => [userId, 'thread', threadId] as const,
  threadPrefix: (userId: string) => [userId, 'thread'] as const,
  appearance: (userId: string) => [userId, 'appearance'] as const,
  today: (userId: string) => [userId, 'today'] as const,
};
