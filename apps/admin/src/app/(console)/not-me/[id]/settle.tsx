'use client';

import { useState, useTransition } from 'react';

import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { settleNotMe } from '@/lib/lost-actions';

type SettleProps = { id: string; old: string; next: string; changed: boolean };

/** Who the account belongs to. Each says what happens then. */
export function Settle({ id, old, next, changed }: SettleProps) {
  const [picked, setPicked] = useState<'back' | 'keep' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const choices = [
    {
      answer: 'back' as const,
      label: changed ? 'It was not them. Put the old email back' : 'It was not them. Stop the change',
      then: changed ? `The account opens again with ${old}, and every phone is signed out.` : `The account stays on ${old}.`,
    },
    {
      answer: 'keep' as const,
      label: 'It was them after all',
      then: changed ? `The account opens again with ${next}.` : `The email changes to ${next} now.`,
    },
  ];
  return (
    <div className={styles.section}>
      {choices.map(({ answer, label, then }) => (
        <div key={answer}>
          <Button
            kind={answer === 'back' ? 'primary' : 'secondary'}
            busy={busy && picked === answer}
            busyLabel="Saving"
            disabled={busy}
            onClick={() => {
              setPicked(answer);
              setProblem(null);
              start(async () => setProblem(await settleNotMe(id, answer)));
            }}>
            {label}
          </Button>
          <p className="muted" style={{ marginTop: 6 }}>
            {then}
          </p>
        </div>
      ))}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
