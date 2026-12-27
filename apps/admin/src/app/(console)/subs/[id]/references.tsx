'use client';

import { useId, useState, useTransition } from 'react';

import styles from '@/components/review/review.module.css';
import { Button, TextButton } from '@/components/ui/button';
import { Badge, Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { formatDay } from '@/lib/format';
import { NOTE_MAX } from '@/lib/review';

import { recordReference, type Heard } from './actions';

export type Reference = {
  id: string;
  name: string;
  email: string;
  relationship: string;
  answer: { outcome: string; note: string | null; recorded_at: string } | null;
};

const OUTCOMES = [
  { value: 'good', label: 'Good', tone: 'done' },
  { value: 'concern', label: 'Has a concern', tone: 'fix' },
  { value: 'no_answer', label: 'Asked, no answer yet', tone: 'wait' },
] as const;

type ReferenceCardProps = { reference: Reference; subName: string; editable: boolean };

/** One person to contact, and what they said. Only the team ever sees the answer. */
export function ReferenceCard({ reference, subName, editable }: ReferenceCardProps) {
  const { answer } = reference;
  const group = useId();
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState(answer?.outcome ?? null);
  const [note, setNote] = useState(answer?.note ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const saved = OUTCOMES.find((one) => one.value === answer?.outcome);

  function save(next: Heard['outcome']) {
    setProblem(null);
    start(async () => {
      const wrong = await recordReference({ reference: reference.id, seenEmail: reference.email, outcome: next, note: next ? note : '' });
      setProblem(wrong);
      if (wrong) return;
      setEditing(false);
      if (!next) {
        setOutcome(null);
        setNote('');
      }
    });
  }

  return (
    <div className={styles.person}>
      <h3>
        {reference.name} {saved ? <Badge tone={saved.tone}>{saved.label}</Badge> : <Badge tone="idle">Not asked yet</Badge>}
      </h3>
      <p>
        <span className="muted">{reference.relationship} · </span>
        <a href={mailTo(reference, subName)}>{reference.email}</a>
      </p>
      {answer && !editing && (
        <>
          {answer.note && <p>“{answer.note}”</p>}
          <p className="muted">Written down {formatDay(answer.recorded_at)}</p>
        </>
      )}
      {editable && !editing && <Button onClick={() => setEditing(true)}>{answer ? 'Change' : 'Write down their answer'}</Button>}
      {editable && editing && (
        <>
          <fieldset className={styles.outcomes}>
            <legend className="sr-only">What did {reference.name} say?</legend>
            {OUTCOMES.map(({ value, label }) => (
              <label key={value} className={styles.reason}>
                <input type="radio" name={group} checked={outcome === value} onChange={() => setOutcome(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <TextArea
            label="What they said, if you want to keep it"
            note="Only the team sees this."
            value={note}
            rows={2}
            maxLength={NOTE_MAX}
            onChange={(event) => setNote(event.target.value)}
          />
          {problem && <Problem>{problem}</Problem>}
          <div className={styles.buttons}>
            <Button kind="primary" busy={busy} busyLabel="Saving" disabled={!outcome} onClick={() => save(outcome as Heard['outcome'])}>
              Save
            </Button>
            <Button disabled={busy} onClick={() => setEditing(false)}>
              Back
            </Button>
            {answer && (
              <TextButton disabled={busy} onClick={() => save(null)}>
                Clear it
              </TextButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Opens an email with the questions already in it. */
function mailTo({ name, email }: Reference, subName: string): string {
  const first = name.trim().split(/\s+/)[0];
  const subject = `A quick question about ${subName}`;
  const body = [
    `Hi ${first},`,
    `${subName} wants to sub at small schools through Subloom, and gave us your name.`,
    'Could you answer three things? One line each is plenty.',
    '1. How do you know them?\n2. How are they with kids?\n3. Is there any reason they should not work with kids?',
    'We do not share your answer with them.',
    'Thank you,\nThe Subloom team',
  ].join('\n\n');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
