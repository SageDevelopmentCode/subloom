'use client';

import { useState, useTransition } from 'react';

import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

import { settleReport } from './actions';

export function Settle({ id }: { id: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className={styles.section}>
      <div>
        <Button
          kind="primary"
          busy={busy}
          busyLabel="Saving"
          onClick={() => {
            setProblem(null);
            start(async () => setProblem(await settleReport(id)));
          }}>
          I dealt with this
        </Button>
      </div>
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
