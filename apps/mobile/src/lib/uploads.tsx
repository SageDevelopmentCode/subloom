import { createContext, use, useCallback, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo } from 'react-native';

import { hasDocument, type DocumentKind } from '@/lib/account';
import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useSession } from '@/lib/session';
import { uploadDocument, UploadError, type Picked } from '@/lib/upload';

export type Upload = {
  status: 'empty' | 'sending' | 'failed' | 'done';
  progress: number;
  name?: string;
  /** The picture on this phone, while there is one to show. */
  preview?: string;
  message?: string;
};

type Entry = { picked: Picked; status: 'sending' | 'failed' | 'done'; progress: number; message?: string };

type UploadsState = {
  get: (kind: DocumentKind) => Upload;
  send: (kind: DocumentKind, picked: Picked) => void;
  retry: (kind: DocumentKind) => void;
  /** Resolves when nothing is on its way any more. True when every upload worked. */
  settled: () => Promise<boolean>;
};

const UploadsContext = createContext<UploadsState | null>(null);

export function useUploads() {
  const value = use(UploadsContext);
  if (!value) throw new Error('useUploads must be used inside <UploadsProvider>');
  return value;
}

/** Lives above the sign-up screens, so a photo keeps sending while the person moves on. */
export function UploadsProvider({ children }: PropsWithChildren) {
  const { account, refresh } = useSession();
  const [entries, setEntries] = useState<Partial<Record<DocumentKind, Entry>>>({});
  const running = useRef(new Map<DocumentKind, { abort: AbortController; done: Promise<boolean> }>());
  const school = account?.school ?? null;

  const send = useCallback(
    (kind: DocumentKind, picked: Picked) => {
      if (!school) return;
      const before = running.current.get(kind);
      before?.abort.abort();

      const abort = new AbortController();
      const update = (patch: Partial<Entry>) => {
        if (abort.signal.aborted) return;
        setEntries((all) => ({
          ...all,
          [kind]: { ...(all[kind] ?? { picked, status: 'sending', progress: 0 }), ...patch },
        }));
      };
      update({ picked, status: 'sending', progress: 0, message: undefined });

      const run = async () => {
        // Two of the same kind must not write at once, or the older photo could win.
        await before?.done;
        if (abort.signal.aborted) return false;
        try {
          await uploadDocument(school, kind, picked, {
            signal: abort.signal,
            onProgress: (progress) => update({ progress }),
          });
          if (abort.signal.aborted) return false;
          await refresh().catch(() => {});
          update({ status: 'done', progress: 1 });
          haptics.success();
          AccessibilityInfo.announceForAccessibility('Uploaded');
          return true;
        } catch (error) {
          if (abort.signal.aborted) return false;
          const message = error instanceof UploadError ? error.message : explain(error);
          update({ status: 'failed', message });
          haptics.error();
          AccessibilityInfo.announceForAccessibility(`Upload failed. ${message}`);
          return false;
        } finally {
          if (running.current.get(kind)?.abort === abort) running.current.delete(kind);
        }
      };
      running.current.set(kind, { abort, done: run() });
    },
    [school, refresh]
  );

  const value = useMemo<UploadsState>(
    () => ({
      get(kind) {
        const entry = entries[kind];
        const saved = account?.documents.find((doc) => doc.kind === kind);
        if (entry) {
          const { uri, name, type } = entry.picked;
          return { ...entry, name, preview: type === 'image' && kind === 'proof' ? uri : undefined };
        }
        if (account && hasDocument(account, kind)) {
          return { status: 'done', progress: 1, name: saved?.file_name ?? undefined };
        }
        return { status: 'empty', progress: 0 };
      },
      send,
      retry(kind) {
        const entry = entries[kind];
        if (entry) send(kind, entry.picked);
      },
      async settled() {
        const results = await Promise.all([...running.current.values()].map((job) => job.done));
        return results.every(Boolean);
      },
    }),
    [account, entries, send]
  );

  return <UploadsContext value={value}>{children}</UploadsContext>;
}
