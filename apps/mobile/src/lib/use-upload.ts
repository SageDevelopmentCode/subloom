import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { explain } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { forget, sendFile, UploadError, type Picked, type SentFile } from '@/lib/upload';
import type { Upload } from '@/lib/uploads';

const EMPTY: Upload = { status: 'empty', progress: 0 };

/**
 * One file for a form that is not saved yet. It starts sending as soon as it is picked, so there is
 * little left to wait for at the end. A file that is never saved is cleared out by the daily clean-up.
 */
export function useUpload(bucket: string, name: string) {
  const [upload, setUpload] = useState<Upload>(EMPTY);
  const job = useRef<{ abort: AbortController; picked: Picked; sent: Promise<SentFile | null> } | null>(null);
  useEffect(() => () => job.current?.abort.abort(), []);

  const send = useCallback(
    (picked: Picked) => {
      job.current?.abort.abort();
      const abort = new AbortController();
      const show = (next: Upload) => {
        if (!abort.signal.aborted) setUpload(next);
      };
      const about = { name: picked.name, preview: picked.type === 'image' ? picked.uri : undefined };
      show({ ...about, status: 'sending', progress: 0 });

      const run = async (): Promise<SentFile | null> => {
        try {
          const { uri, ...sent } = await sendFile(bucket, name, picked, {
            signal: abort.signal,
            onProgress: (progress) => show({ ...about, status: 'sending', progress }),
          });
          // Only the smaller copy that was sent. The one they picked is still on the screen.
          if (uri !== picked.uri) forget(uri);
          if (abort.signal.aborted) return null;
          show({ ...about, status: 'done', progress: 1 });
          haptics.success();
          AccessibilityInfo.announceForAccessibility('Uploaded');
          return sent;
        } catch (error) {
          if (abort.signal.aborted) return null;
          // Those say what is wrong with the file, such as its size.
          if (!(error instanceof UploadError)) report(error, `uploading a file (${name})`);
          const message = error instanceof UploadError ? error.message : explain(error);
          show({ ...about, status: 'failed', progress: 0, message });
          haptics.error();
          AccessibilityInfo.announceForAccessibility(`Upload failed. ${message}`);
          return null;
        }
      };
      job.current = { abort, picked, sent: run() };
    },
    [bucket, name]
  );

  return {
    upload,
    send,
    retry: () => job.current && send(job.current.picked),
    clear() {
      job.current?.abort.abort();
      job.current = null;
      setUpload(EMPTY);
    },
    /** The file once it has arrived, or null when there is none or it failed. */
    sent: () => job.current?.sent ?? Promise.resolve(null),
  };
}
