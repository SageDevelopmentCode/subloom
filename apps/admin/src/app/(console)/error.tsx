'use client';

import { useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

export default function ConsoleError({ retry }: { error: unknown; retry: () => void }) {
  const [busy, start] = useTransition();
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
