'use client';

import { useState, useTransition, type ReactNode } from 'react';

import { Facts } from '@/components/review/facts';
import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Badge, Problem } from '@/components/ui/card';
import { VOUCHES } from '@/lib/review';

import { settleVouch } from './actions';

export type VouchAnswer = {
  id: string;
  name: string;
  job: string;
  email: string | null;
  phone: string | null;
  outcome: string;
  answers: [string, string][];
  note: string | null;
  said: string;
  handled: string | null;
};

/** What one person from a past job said. Only the team ever sees this. */
export function VouchCard({ vouch }: { vouch: VouchAnswer }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const outcome = VOUCHES[vouch.outcome] ?? VOUCHES.doubts;
  return (
    <div className={styles.person}>
      <h3>
        {vouch.name} <Badge tone={outcome.tone}>{outcome.label}</Badge>
      </h3>
      <p className="muted">{vouch.job}</p>
      {vouch.note && <p>“{vouch.note}”</p>}
      <div>
        <Facts
          rows={[
            ...(vouch.phone ? ([['Call', <a key="call" href={`tel:${vouch.phone}`}>{vouch.phone}</a>]] as [string, ReactNode][]) : []),
            // Only kept when there is something to ask them about.
            ...(vouch.email ? ([['Email', <a key="email" href={`mailto:${vouch.email}`}>{vouch.email}</a>]] as [string, ReactNode][]) : []),
            ...vouch.answers,
            ['Answered', vouch.said],
          ]}
        />
      </div>
      {outcome.next && !vouch.handled && (
        <>
          <p>{outcome.next}</p>
          <Button
            kind="primary"
            busy={busy}
            busyLabel="Saving"
            onClick={() => {
              setProblem(null);
              start(async () => setProblem(await settleVouch(vouch.id)));
            }}>
            I dealt with this
          </Button>
        </>
      )}
      {vouch.handled && <p className="muted">Dealt with {vouch.handled}</p>}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
