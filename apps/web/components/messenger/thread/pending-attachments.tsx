'use client';

import { FileText, Loader2, X } from 'lucide-react';
import { kindLabel } from './attachment-tiles';
import type { PendingAttachment } from './use-attachments';

/** The photos and files in the composer, above the text box, each with its own remove button. */
export function PendingAttachments({
  items,
  onRemove,
}: {
  items: readonly PendingAttachment[];
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="scrollbar-thin flex gap-2 overflow-x-auto px-2.5 pt-2.5 pb-0.5">
      {items.map((item) => (
        <div key={item.id} className="relative shrink-0" title={item.name}>
          {item.preview ? (
            // biome-ignore lint/performance/noImgElement: a local picture of the file being attached
            <img src={item.preview} alt={item.name} className="size-16 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-16 w-44 items-center gap-2.5 rounded-2xl bg-foreground/[0.06] px-2.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-color)]/15 text-[var(--accent-color)]">
                <FileText className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-medium">{item.name}</span>
                <span className="block text-[12px] text-muted-foreground">
                  {kindLabel(item.type)}
                </span>
              </span>
            </div>
          )}
          {!item.uploaded && (
            <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/35 text-white">
              <Loader2 className="size-5 animate-spin" aria-label="Attaching" />
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="absolute -top-1 -right-1 flex size-5.5 items-center justify-center rounded-full bg-foreground text-background shadow-float transition-transform hover:scale-110"
            aria-label={`Remove ${item.name}`}
          >
            <X className="size-3.5" strokeWidth={2.5} />
          </button>
        </div>
      ))}
    </div>
  );
}
