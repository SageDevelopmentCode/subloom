'use client';

import { useState, useTransition } from 'react';

import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { momentAt } from '@/lib/format';
import type { PayAnswer } from '@/lib/pay';
import { moneyWords, payCents } from '@mobile/lib/rate';

import { settlePay } from './actions';

export type Choice = { answer: PayAnswer; label: string; then: string };
type Times = { day: string; zone: string; from: string; to: string; rate: number };

/** What the team can decide. Each says what happens then. */
export function Settle({ id, choices, times }: { id: string; choices: readonly Choice[]; times: Times | null }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [picked, setPicked] = useState<PayAnswer | null>(null);
  const [from, setFrom] = useState(times?.from ?? '');
  const [to, setTo] = useState(times?.to ?? '');
  const [busy, start] = useTransition();
  const hours = times && { from: momentAt(times.day, from, times.zone), to: momentAt(times.day, to, times.zone) };
  const minutes = hours?.from && hours.to ? (Date.parse(hours.to) - Date.parse(hours.from)) / 60_000 : 0;

  const send = (answer: PayAnswer) => {
    setPicked(answer);
    setProblem(null);
    start(async () => setProblem(await settlePay(id, answer, answer === 'hours' ? hours : null)));
  };
  return (
    <div className={styles.section}>
      {choices.map(({ answer, label, then }) => (
        <div key={answer}>
          <Button kind="secondary" busy={busy && picked === answer} busyLabel="Saving" disabled={busy} onClick={() => send(answer)}>
            {label}
          </Button>
          <p className="muted" style={{ marginTop: 6 }}>
            {then}
          </p>
        </div>
      ))}
      {times && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 12 }}>
            <Field label="Real start" type="time" value={from} onChange={(event) => setFrom(event.target.value)} />
            <Field label="Real end" type="time" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <Button kind="secondary" busy={busy && picked === 'hours'} busyLabel="Saving" disabled={busy || minutes <= 0} onClick={() => send('hours')}>
            Change the hours
          </Button>
          <p className="muted" style={{ marginTop: 6 }}>
            {minutes > 0 ? `The day counts as these hours, and pays ${moneyWords(payCents(times.rate, minutes))}.` : 'The end has to be after the start.'}
          </p>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
