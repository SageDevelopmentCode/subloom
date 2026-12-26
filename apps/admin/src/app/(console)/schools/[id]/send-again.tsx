'use client';

import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

import { sendAgain } from './actions';
import styles from './review.module.css';

export function SendAgain({ schoolId }: { schoolId: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className={styles.result}>
      <Problem>{problem ?? 'Saved, but the email to the owner did not go.'}</Problem>
      <Button busy={busy} busyLabel="Sending" onClick={() => start(async () => setProblem(await sendAgain(schoolId)))}>
        Send again
      </Button>
    </div>
  );
}
