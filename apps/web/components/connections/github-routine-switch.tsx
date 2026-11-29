'use client';

import { queryKeys } from '@hikiuke/api-client/keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/web-api';

type Path = 'pull-requests' | 'failed-builds';

const COPY: Record<
  Path,
  { label: string; hint: string; on: string; onHint: string; off: string; offHint: string }
> = {
  'pull-requests': {
    label: 'Review pull requests',
    hint: 'Each new or updated pull request: I run its tests in a Solari sandbox, map what it touches with Graphify and write one review. I post only after you approve.',
    on: 'Reviewing pull requests',
    onHint:
      'Open or update a pull request and I test it in a sandbox, then ask you before posting.',
    off: 'Stopped reviewing pull requests',
    offHint: 'New pull requests no longer start reviews. Nothing else changed.',
  },
  'failed-builds': {
    label: 'Diagnose failed builds',
    hint: 'Each failed GitHub Actions run: I find the real cause and the log line it comes from, and suggest the smallest fix. On a pull request I ask before commenting.',
    on: 'Diagnosing failed builds',
    onHint: 'When a GitHub Actions run fails I read its log and tell you why.',
    off: 'Stopped diagnosing failed builds',
    offHint: 'Failed runs no longer start a diagnosis. Nothing else changed.',
  },
};

/** One GitHub routine, on or off. Scope is the repositories chosen on GitHub. */
export function GitHubRoutineSwitch({ path }: { path: Path }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const key = queryKeys.githubRoutine(user.id, path);
  const copy = COPY[path];
  const { data } = useQuery({ queryKey: key, queryFn: () => api.githubRoutine(path) });
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.setGitHubRoutine(path, enabled),
    onSuccess: (result) => {
      queryClient.setQueryData(key, { enabled: result.enabled, exists: result.enabled });
      toast(result.enabled ? copy.on : copy.off, {
        description: result.enabled ? copy.onHint : copy.offHint,
      });
    },
    onError: (error) => toast.error("Couldn't change it", { description: error.message }),
  });
  const id = `github-routine-${path}`;

  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={data?.enabled ?? false}
        disabled={!data || toggle.isPending}
        onCheckedChange={(checked) => toggle.mutate(checked)}
        className="mt-0.5"
      />
      <div className="space-y-0.5">
        <label htmlFor={id} className="block cursor-pointer text-[13px] font-medium">
          {copy.label}
        </label>
        <p id={`${id}-hint`} className="text-[12.5px] text-muted-foreground">
          {copy.hint}
        </p>
      </div>
    </div>
  );
}
