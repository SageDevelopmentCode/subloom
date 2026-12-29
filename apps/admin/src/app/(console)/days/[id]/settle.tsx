'use client';

import { useState, useTransition } from 'react';

import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

import { settleDay } from './actions';

type Side = 'school' | 'sub';

/** Two answers, and each says what happens then. */
export function Settle({ id, sides }: { id: string; sides: Record<Side, { label: string; then: string }> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [picked, setPicked] = useState<Side | null>(null);
  const [busy, start] = useTransition();
  return (
    <div className={styles.section}>
      {(['school', 'sub'] as const).map((side) => (
        <div key={side}>
          <Button
            kind="secondary"
            busy={busy && picked === side}
            busyLabel="Saving"
            disabled={busy}
            onClick={() => {
              setPicked(side);
              setProblem(null);
              start(async () => setProblem(await settleDay(id, side)));
            }}>
            {sides[side].label}
          </Button>
          <p className="muted" style={{ marginTop: 6 }}>
            {sides[side].then}
          </p>
        </div>
      ))}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
