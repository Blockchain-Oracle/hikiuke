'use client';

import { type Attachment, isPhoto } from '@hikiuke/core/attachments';
import { cn } from 'cn';
import { FileText } from 'lucide-react';

/** Where the browser fetches one of your own uploads (the owner comes from the session). */
export function attachmentUrl(key: string): string {
  const [id, name] = key.split('/').slice(-2);
  return `/api/v1/uploads/${id}/${encodeURIComponent(name ?? '')}`;
}

const KIND_LABEL: Record<string, string> = {
  'application/pdf': 'PDF',
  'text/plain': 'Text',
  'text/csv': 'Spreadsheet (CSV)',
  'text/markdown': 'Text',
};

export function kindLabel(type: string): string {
  return KIND_LABEL[type] ?? 'File';
}

/**
 * The photos and files on one of your messages, the way a messenger shows them: photos as
 * pictures, files as a row with their kind. Each opens full size in a new tab.
 */
export function AttachmentTiles({
  attachments,
  inverted,
}: {
  attachments: readonly Attachment[];
  /** On the owner's accent-coloured bubble. */
  inverted?: boolean;
}) {
  const photos = attachments.filter((a) => isPhoto(a.type));
  const files = attachments.filter((a) => !isPhoto(a.type));
  return (
    <div className="flex flex-col gap-1.5">
      {photos.length > 0 && (
        <div className={cn('grid gap-1', photos.length > 1 && 'grid-cols-2')}>
          {photos.map((photo) => (
            <a
              key={photo.key}
              href={attachmentUrl(photo.key)}
              target="_blank"
              rel="noopener"
              className="block overflow-hidden rounded-[14px]"
              title={photo.name}
            >
              {/* biome-ignore lint/performance/noImgElement: a private upload served by our own API */}
              <img
                src={attachmentUrl(photo.key)}
                alt={photo.name}
                loading="lazy"
                className={cn(
                  'w-full object-cover',
                  photos.length > 1 ? 'aspect-square' : 'max-h-[320px] min-h-24',
                )}
              />
            </a>
          ))}
        </div>
      )}
      {files.map((file) => (
        <a
          key={file.key}
          href={attachmentUrl(file.key)}
          target="_blank"
          rel="noopener"
          className={cn(
            'flex items-center gap-2.5 rounded-[14px] p-2 pr-3 transition-colors',
            inverted
              ? 'bg-white/15 hover:bg-white/25'
              : 'bg-foreground/[0.05] hover:bg-foreground/[0.09]',
          )}
        >
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              inverted ? 'bg-white/20' : 'bg-[var(--accent-color)]/15 text-[var(--accent-color)]',
            )}
          >
            <FileText className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-medium">{file.name}</span>
            <span
              className={cn(
                'block text-[12.5px]',
                inverted ? 'text-white/75' : 'text-muted-foreground',
              )}
            >
              {kindLabel(file.type)}
            </span>
          </span>
        </a>
      ))}
    </div>
  );
}
