import type { ReceiptPreview } from '@hikiuke/core/receipts';
import { describeSlot } from '@hikiuke/core/zoned-time';
import type { ReactNode } from 'react';

function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={`grid gap-3 py-1 ${wide ? 'grid-cols-[9.5rem_1fr]' : 'grid-cols-[4.5rem_1fr]'}`}
    >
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
  if (preview.type === 'browser_action') {
    return {
      logo: null,
      approveLabel: `Approve and press “${preview.button}”`,
      done: `Pressed “${preview.button}”.`,
      doneAlone: 'Done on its own, as your settings allow.',
      nothingHappened: 'Nothing was pressed.',
      openLabel: 'Open the page',
      openUrl: preview.url,
    };
  }
  if (preview.type === 'github_comment') {
    return {
      logo: '/logos/github-light.svg',
      approveLabel: 'Approve and post',
      done: 'Posted on the pull request.',
      doneAlone: 'Posted on its own, as your settings allow.',
      nothingHappened: 'Nothing was posted.',
      openLabel: 'Open on GitHub',
      openUrl: preview.prUrl,
    };
  }
  if (preview.type === 'app_action') {
    return {
      logo: preview.logo,
      approveLabel: `Approve in ${preview.appName}`,
      done: `Done in ${preview.appName}.`,
      doneAlone: `Done in ${preview.appName}.`,
      nothingHappened: `Nothing was changed in ${preview.appName}.`,
      openLabel: `Open ${preview.appName}`,
      openUrl: null,
    };
  }
  if (preview.type === 'github_review') {
    return {
      logo: '/logos/github-light.svg',
      approveLabel: 'Approve and post',
      done: 'Posted on the pull request.',
      doneAlone: 'Posted on its own, as your settings allow.',
      nothingHappened: 'Nothing was posted.',
      openLabel: 'Open on GitHub',
      openUrl: preview.prUrl,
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
  if (preview.type === 'browser_action') {
    return (
      <>
        <Field label="Page" wide>
          {preview.url}
        </Field>
        {preview.pageTitle && (
          <Field label="Title" wide>
            {preview.pageTitle}
          </Field>
        )}
        <Field label="Button" wide>
          {preview.button}
        </Field>
        <Field label="Does" wide>
          {preview.summary}
        </Field>
        {preview.fields.length === 0 ? (
          <Field label="Sends" wide>
            No form fields
          </Field>
        ) : (
          preview.fields.map((field) => (
            <Field key={`${field.label}-${field.value}`} label={field.label.replace(/:$/, '')} wide>
              {field.value}
            </Field>
          ))
        )}
      </>
    );
  }
  if (preview.type === 'app_action') {
    return (
      <>
        <Field label="App">{preview.appName}</Field>
        <Field label="Does" wide>
          {preview.summary}
        </Field>
        <Field label="Action" wide>
          {preview.action}
          {preview.destructive ? ' (removes or overwrites something)' : ''}
        </Field>
        {Object.entries(preview.arguments).map(([key, value]) => (
          <Field key={key} label={key} wide>
            {typeof value === 'string' ? value : JSON.stringify(value)}
          </Field>
        ))}
      </>
    );
  }
  if (preview.type === 'github_comment') {
    return (
      <>
        <Field label="Repo">{preview.repo}</Field>
        <Field label="PR">
          #{preview.number} {preview.title}
        </Field>
        <Field label="Posts">One comment on the conversation.</Field>
      </>
    );
  }
  if (preview.type === 'github_review') {
    return (
      <>
        <Field label="Repo">{preview.repo}</Field>
        <Field label="PR">
          #{preview.number} {preview.title}
        </Field>
        <Field label="Commit">{preview.commitSha.slice(0, 12)}</Field>
        <Field label="Posts">
          One review comment
          {preview.comments.length > 0
            ? ` and ${preview.comments.length} inline ${preview.comments.length === 1 ? 'comment' : 'comments'}`
            : ''}
          . Never approves or merges.
        </Field>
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
