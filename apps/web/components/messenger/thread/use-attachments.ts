'use client';

import { ATTACHMENTS_MAX, type Attachment, isPhoto } from '@hikiuke/core/attachments';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/** Matches what POST /api/v1/uploads takes. */
const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
};
const ALLOWED_TYPES = new Set(Object.values(TYPE_BY_EXTENSION));

/** For the file picker: what Hikiuke can read. */
export const ATTACH_ACCEPT = [...ALLOWED_TYPES, '.md', '.csv', '.txt'].join(',');

export interface PendingAttachment {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  /** A local picture of a photo, shown before (and while) it uploads. */
  readonly preview: string | null;
  /** Set once the upload has finished. */
  readonly uploaded: Attachment | null;
}

/** Some systems leave .md and .csv files without a type; the extension tells us. */
function typeOf(file: File): string {
  if (ALLOWED_TYPES.has(file.type)) return file.type;
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? '';
  return TYPE_BY_EXTENSION[extension] ?? file.type;
}

async function upload(file: File, type: string): Promise<Attachment> {
  const form = new FormData();
  form.append('file', type === file.type ? file : new File([file], file.name, { type }));
  const response = await fetch('/api/v1/uploads', { method: 'POST', body: form });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "Couldn't attach that. Try again.");
  return { key: body.key, name: body.name, type: body.type };
}

/**
 * Photos and files waiting in the composer ("show it the paper"). Each starts uploading the moment
 * it's added, so Send is ready by the time you've typed a note.
 */
export function useAttachments() {
  const [items, setItems] = useState<PendingAttachment[]>([]);
  const current = useRef(items);
  current.current = items;

  const remove = useCallback((id: string) => {
    const item = current.current.find((i) => i.id === id);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    setItems((list) => list.filter((i) => i.id !== id));
  }, []);

  const add = useCallback(
    (files: FileList | readonly File[]) => {
      const room = ATTACHMENTS_MAX - current.current.length;
      const picked = [...files];
      if (picked.length > room) {
        toast(`One message can carry ${ATTACHMENTS_MAX} files.`);
      }
      for (const file of picked.slice(0, Math.max(0, room))) {
        const type = typeOf(file);
        if (!ALLOWED_TYPES.has(type)) {
          toast.error(`${file.name} can't be read`, {
            description: 'Attach a photo (JPEG, PNG, WebP), a PDF or a text file.',
          });
          continue;
        }
        if (file.size > UPLOAD_MAX_BYTES) {
          toast.error(`${file.name} is over 10 MB`);
          continue;
        }
        const id = crypto.randomUUID();
        const preview = isPhoto(type) ? URL.createObjectURL(file) : null;
        setItems((list) => [...list, { id, name: file.name, type, preview, uploaded: null }]);
        upload(file, type)
          .then((uploaded) =>
            setItems((list) => list.map((i) => (i.id === id ? { ...i, uploaded } : i))),
          )
          .catch((error: Error) => {
            toast.error(`${file.name} didn't attach`, { description: error.message });
            remove(id);
          });
      }
    },
    [remove],
  );

  const clear = useCallback(() => {
    for (const item of current.current) if (item.preview) URL.revokeObjectURL(item.preview);
    setItems([]);
  }, []);

  useEffect(() => clear, [clear]);

  return {
    items,
    add,
    remove,
    clear,
    uploading: items.some((i) => !i.uploaded),
    ready: items.flatMap((i) => (i.uploaded ? [i.uploaded] : [])),
  };
}
