'use client';

import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { EMAILS_OFF } from '@/lib/review';

import styles from './review.module.css';

type SendAgainProps = { id: string; off: boolean; sendAgain: (id: string) => Promise<string | null> };

export function SendAgain({ id, off, sendAgain }: SendAgainProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className={styles.result}>
      <Problem>{problem ?? (off ? EMAILS_OFF : 'Saved, but the email to them did not go.')}</Problem>
      <Button busy={busy} busyLabel="Sending" onClick={() => start(async () => setProblem(await sendAgain(id)))}>
        Send again
      </Button>
    </div>
  );
}
