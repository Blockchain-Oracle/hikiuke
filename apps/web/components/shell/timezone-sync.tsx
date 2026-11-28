'use client';

import { useEffect } from 'react';
import { api } from '@/lib/web-api';

const SYNCED_KEY = 'hikiuke.timezone-synced';

/** Schedules run in the user's own time; this captures it once per browser session. */
export function TimezoneSync({ savedTimezone }: { savedTimezone: string | null }) {
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timezone || timezone === savedTimezone) return;
    if (sessionStorage.getItem(SYNCED_KEY) === timezone) return;
    void api.setTimezone(timezone).then(() => sessionStorage.setItem(SYNCED_KEY, timezone));
  }, [savedTimezone]);
  return null;
}
