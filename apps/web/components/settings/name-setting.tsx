'use client';

import { USER_NAME_MAX_CHARS } from '@hikiuke/core/constants';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';

/** The name Hikiuke calls you, on calls and in greetings. Sign-in fills it; you can change it. */
export function NameSetting() {
  const user = useUser();
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [pending, setPending] = useState(false);
  const next = name.replace(/\s+/g, ' ').trim();
  const changed = next.length > 0 && next !== user.name;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!changed) return;
    setPending(true);
    const result = await authClient.updateUser({ name: next });
    setPending(false);
    if (result.error) {
      toast.error("Couldn't change your name", { description: result.error.message });
      return;
    }
    setName(next);
    toast.success(`Hikiuke will call you ${next.split(' ')[0]}`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex items-center gap-2">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={USER_NAME_MAX_CHARS}
        aria-label="Your name"
        autoComplete="name"
        className="h-9"
      />
      <Button type="submit" size="sm" disabled={!changed || pending}>
        {pending ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
