import type { ReceiptPreview } from '@hikiuke/core/receipts';
import { describeSlot } from '@hikiuke/core/zoned-time';
import type { ReactNode } from 'react';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-3 py-1">
      <dt className="text-text-3">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children}</dd>
    </div>
  );
}

/** Copy that depends on what kind of action the Receipt is for. */
export function receiptCopy(preview: ReceiptPreview) {
  if (preview.type === 'email_reply') {
    return {
      logo: '/logos/gmail.svg',
      approveLabel: 'Approve and send',
      done: 'Sent.',
      doneAlone: 'Sent on its own, as your settings allow.',
      nothingHappened: 'Nothing was sent.',
      openLabel: 'Open in Gmail',
      openUrl: preview.threadUrl,
    };
  }
  const moved = preview.action === 'move';
  return {
    logo: '/logos/googlecalendar.svg',
    approveLabel: moved ? 'Approve and move' : 'Approve and add',
    done: moved ? 'Moved on your calendar.' : 'Added to your calendar.',
    doneAlone: 'Done on its own, as your settings allow.',
    nothingHappened: 'Your calendar was not changed.',
    openLabel: 'Open in Calendar',
    openUrl: preview.eventUrl,
  };
}

/** The exact values the action will use, in mono, so nothing is paraphrased. */
export function ReceiptFields({ preview }: { preview: ReceiptPreview }) {
  if (preview.type === 'email_reply') {
    return (
      <>
        <Field label="From">{preview.from}</Field>
        <Field label="To">{preview.to.join(', ')}</Field>
        {preview.cc.length > 0 && <Field label="Cc">{preview.cc.join(', ')}</Field>}
        <Field label="Subject">{preview.subject}</Field>
      </>
    );
  }
  return (
    <>
      <Field label="Calendar">{preview.calendar}</Field>
      <Field label="Event">{preview.title}</Field>
      <Field label="When">
        {describeSlot(preview.start, preview.end, preview.timeZone)} ({preview.timeZone})
      </Field>
      {preview.previousStart && (
        <Field label="Was">{preview.previousStart.replace('T', ' ').slice(0, 16)}</Field>
      )}
      <Field label="Guests">
        {preview.attendees.length ? preview.attendees.join(', ') : 'No guests'}
      </Field>
      <Field label="Emails">
        {preview.notifyGuests ? 'Google emails the guests about this' : 'Guests are not emailed'}
      </Field>
      {preview.action === 'create' && (
        <Field label="Video">{preview.meetLink ? 'Google Meet link' : 'None'}</Field>
      )}
    </>
  );
}
