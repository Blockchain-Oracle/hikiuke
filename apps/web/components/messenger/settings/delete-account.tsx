'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '@/components/shell/user-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

const CONFIRM_WORD = 'delete';

/**
 * Delete this account and everything it kept (messenger.md §8). The owner types the word, the
 * server revokes connections at their providers and deletes every row, and the app says so.
 */
export function DeleteAccount() {
  const user = useUser();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    const response = await fetch('/api/v1/me', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: CONFIRM_WORD }),
    });
    if (!response.ok) {
      setPending(false);
      toast.error("Couldn't delete the account", {
        description: 'Nothing was deleted. Try again.',
      });
      return;
    }
    window.location.assign('/sign-in?deleted=1');
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-[15px] font-medium text-failed hover:bg-failed/[0.06]"
      >
        <Trash2 className="size-5" />
        {user.trialEndsAt ? 'Delete this trial now' : 'Delete account'}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this account?</DialogTitle>
            <DialogDescription className="leading-relaxed">
              Every thread, routine, recording and trace goes, and every account you connected is
              disconnected at Google and GitHub. This can't be undone. Type{' '}
              <span className="font-mono font-semibold text-foreground">{CONFIRM_WORD}</span> to
              confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={CONFIRM_WORD}
            autoComplete="off"
            className="h-11 rounded-xl"
          />
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              className="rounded-full"
              disabled={typed.trim().toLowerCase() !== CONFIRM_WORD || pending}
              onClick={() => void confirm()}
            >
              {pending ? 'Deleting…' : 'Delete everything'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
