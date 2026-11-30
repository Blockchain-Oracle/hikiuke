'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import type { MessageAttachment, ThreadListItem } from '@hikiuke/api-client/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { api } from '@/lib/web-api';

/** The thread list. Live events refresh it; nothing polls. */
export function useThreads() {
  const user = useUser();
  return useQuery({ queryKey: queryKeys.threads(user.id), queryFn: () => api.threads() });
}

export function useArchivedThreads(enabled: boolean) {
  const user = useUser();
  return useQuery({
    queryKey: queryKeys.archivedThreads(user.id),
    queryFn: () => api.threads(true),
    enabled,
  });
}

export function useThread(threadId: string) {
  const user = useUser();
  return useQuery({
    queryKey: queryKeys.thread(user.id, threadId),
    queryFn: () => api.thread(threadId),
  });
}

/** The agent's own thread, from the list (it is always first). */
export function useAgentThread(): ThreadListItem | undefined {
  return useThreads().data?.threads.find((t) => t.kind === 'agent');
}

export function useSendMessage(threadId: string) {
  const user = useUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ text, attachments }: { text: string; attachments?: MessageAttachment[] }) =>
      api.sendMessage(threadId, text, attachments),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.thread(user.id, threadId) });
      if (result.outcome === 'note') {
        toast.success('Passed on', {
          description: "It's working, so it will take this into account at its next step.",
        });
      }
    },
    onError: (error) => toast.error("Couldn't send that", { description: error.message }),
  });
}

type ThreadChange = Parameters<typeof api.updateThread>[1];

/** Pin, mute, archive, read or rename, shown at once and put back if the server refuses. */
export function useUpdateThread() {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = queryKeys.threads(user.id);
  return useMutation({
    mutationFn: ({ threadId, change }: { threadId: string; change: ThreadChange }) =>
      api.updateThread(threadId, change),
    onMutate: async ({ threadId, change }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<{ threads: ThreadListItem[] }>(key);
      queryClient.setQueryData<{ threads: ThreadListItem[] }>(key, (data) =>
        data
          ? {
              threads: data.threads
                .map((t) =>
                  t.id === threadId
                    ? {
                        ...t,
                        ...(change.pinned === undefined ? {} : { pinned: change.pinned }),
                        ...(change.muted === undefined ? {} : { muted: change.muted }),
                        ...(change.read ? { unread: false } : {}),
                        ...(change.title ? { title: change.title } : {}),
                      }
                    : t,
                )
                .filter((t) => !(t.id === threadId && change.archived)),
            }
          : data,
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Couldn't change that", { description: error.message });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: queryKeys.archivedThreads(user.id) });
    },
  });
}

export function useDeleteThread() {
  const user = useUser();
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (threadId: string) => api.deleteThread(threadId),
    onSuccess: (_result, threadId) => {
      queryClient.setQueryData<{ threads: ThreadListItem[] }>(queryKeys.threads(user.id), (data) =>
        data ? { threads: data.threads.filter((t) => t.id !== threadId) } : data,
      );
      if (window.location.pathname === `/t/${threadId}`) router.push('/home');
      toast.success('Thread deleted');
    },
    onError: (error) => toast.error("Couldn't delete it", { description: error.message }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.threads(user.id) }),
  });
}
