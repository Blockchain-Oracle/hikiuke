'use client';

import { AuthoritySetting } from '@/components/settings/authority-setting';

/** How much the agent may do alone. The same controls as Settings, so the two never disagree. */
export function AuthorityStep() {
  return (
    <div className="divide-y divide-border rounded-xl border border-border bg-card">
      <div className="space-y-3 px-4 py-4">
        <div className="space-y-0.5">
          <p className="text-[14px] font-medium">Sending email</p>
          <p className="text-[13px] text-muted-foreground">
            Alone means I reply without asking, but only to people you've written to before. Anyone
            new always asks.
          </p>
        </div>
        <AuthoritySetting
          kind="send_email"
          choices={[
            { level: 'ask', label: 'Ask me first' },
            { level: 'known', label: 'Alone for people I know' },
            { level: 'never', label: 'Never' },
          ]}
        />
      </div>
      <div className="space-y-3 px-4 py-4">
        <div className="space-y-0.5">
          <p className="text-[14px] font-medium">Changing your calendar</p>
          <p className="text-[13px] text-muted-foreground">
            Adding or moving events, and whether guests get an email.
          </p>
        </div>
        <AuthoritySetting
          kind="calendar_write"
          choices={[
            { level: 'ask', label: 'Ask me first' },
            { level: 'never', label: 'Never' },
          ]}
        />
      </div>
      <p className="px-4 py-3 text-[12.5px] text-text-3">
        Payments, bookings and deletions always ask, whatever you choose here.
      </p>
    </div>
  );
}
