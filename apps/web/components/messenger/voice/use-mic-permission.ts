'use client';

import { useEffect, useState } from 'react';

export type MicPermission = 'granted' | 'prompt' | 'denied' | 'unknown';

/**
 * The browser's microphone permission, kept current while `watching` (the call screen is open).
 * The first call shows the browser's own prompt, which the page can't draw or see; this lets the
 * call screen say "allow the microphone" instead of sitting on "Calling…".
 */
export function useMicPermission(watching: boolean): MicPermission {
  const [state, setState] = useState<MicPermission>('unknown');

  useEffect(() => {
    if (!watching || !navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    const update = () => setState((status?.state as MicPermission | undefined) ?? 'unknown');
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((result) => {
        status = result;
        update();
        result.addEventListener('change', update);
      })
      .catch(() => setState('unknown'));
    return () => status?.removeEventListener('change', update);
  }, [watching]);

  return state;
}
