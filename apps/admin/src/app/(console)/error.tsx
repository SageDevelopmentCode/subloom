'use client';

import { useEffect, useTransition } from 'react';

import { reportFromBrowser } from '@/app/(console)/actions';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

export default function ConsoleError({ error, retry }: { error: unknown; retry: () => void }) {
  const [busy, start] = useTransition();

  useEffect(() => {
    // Errors from the server come with a digest, and instrumentation.ts has already reported those.
    if (typeof error === 'object' && error !== null && 'digest' in error) return;
    // eslint-disable-next-line no-restricted-syntax -- The report itself failed, so there is nobody left to tell.
    reportFromBrowser(error instanceof Error ? `${error.name}: ${error.message}` : String(error), window.location.pathname).catch(() => {});
  }, [error]);

  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
      <h1>This page did not load</h1>
      <Problem>Something went wrong on our side. If you just sent an answer, check that it saved before you send it again.</Problem>
      <Button kind="primary" busy={busy} busyLabel="Trying" onClick={() => start(() => retry())}>
        Try again
      </Button>
    </div>
  );
}
