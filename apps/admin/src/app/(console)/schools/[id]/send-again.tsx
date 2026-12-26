'use client';

import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { EMAILS_OFF } from '@/lib/review';

import { sendAgain } from './actions';
import styles from './review.module.css';

export function SendAgain({ schoolId, off }: { schoolId: string; off: boolean }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className={styles.result}>
      <Problem>{problem ?? (off ? EMAILS_OFF : 'Saved, but the email to the owner did not go.')}</Problem>
      <Button busy={busy} busyLabel="Sending" onClick={() => start(async () => setProblem(await sendAgain(schoolId)))}>
        Send again
      </Button>
    </div>
  );
}
