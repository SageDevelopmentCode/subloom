'use client';

import { useEffect, useState, useTransition } from 'react';

import review from '@/components/review/review.module.css';
import styles from '@/components/safety/safety.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { MESSAGE_MAX, reportChecks, reportDecisions, type ReportDecision } from '@/lib/review';
import { decideReport, markRead } from '@/lib/safety-actions';
import { toggle } from '@mobile/lib/sub-options';

type SettleProps = {
  id: string;
  /** Who it is about, and who told us. */
  about: string;
  sender: string;
  school: string;
  sub: string;
  paused: boolean;
  approved: boolean;
  checked: string[];
};

/** Tells whoever sent it that someone is reading. Not while the page loads: a link can load it ahead. */
export function Read({ id }: { id: string }) {
  useEffect(() => {
    void markRead(id);
  }, [id]);
  return null;
}

/** What we did, what we decide, and what each of them hears. */
export function Settle({ id, about, sender, school, sub, paused, approved, checked }: SettleProps) {
  const choices = reportDecisions(about, { paused, approved });
  const [checks, setChecks] = useState(checked);
  const [picked, setPicked] = useState<ReportDecision | null>(null);
  // Null until someone types, so another choice brings its own draft.
  const [toSender, setToSender] = useState<string | null>(null);
  const [toOther, setToOther] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const choice = choices.find((one) => one.value === picked);
  const senderWords = toSender ?? choice?.toSender ?? '';
  const otherWords = toOther ?? choice?.toOther ?? '';
  const save = () => {
    if (!choice) return;
    setProblem(null);
    start(async () => {
      const wrong = await decideReport({ id, decision: choice.value, checks, toSender: senderWords, toOther: otherWords });
      setProblem(wrong);
      if (!wrong) {
        setPicked(null);
        setToOther(null);
      }
    });
  };

  return (
    <>
      <div className={review.checks}>
        {reportChecks(school, sub).map((check) => (
          <label key={check.id} className={review.check}>
            <input type="checkbox" checked={checks.includes(check.id)} onChange={() => setChecks(toggle(checks, check.id))} />
            <span>{check.label}</span>
          </label>
        ))}
      </div>
      <fieldset className={styles.choices}>
        <legend className="sr-only">What you decide</legend>
        {choices.map((one) => (
          <label key={one.value} className={styles.choice}>
            <input type="radio" name="decision" checked={picked === one.value} onChange={() => setPicked(one.value)} />
            <span>
              <strong>{one.label}</strong>
              <span className="muted">{one.then}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {choice && choice.value !== 'keep' && (
        <TextArea label={`Message to ${sender}`} note="They told us. They read this in the app." value={senderWords} rows={3} maxLength={MESSAGE_MAX} onChange={(event) => setToSender(event.target.value)} />
      )}
      {choice && choice.value !== 'none' && (
        <TextArea
          label={choice.value === 'keep' ? `Ask or tell ${about} something, if you want` : `Message to ${about}`}
          note="Never say who told us, or which day it was."
          value={otherWords}
          rows={3}
          maxLength={MESSAGE_MAX}
          onChange={(event) => setToOther(event.target.value)}
        />
      )}
      {problem && <Problem>{problem}</Problem>}
      {choice && (
        <div className={review.buttons}>
          <Button kind={choice.value === 'off' ? 'danger' : 'primary'} busy={busy} busyLabel="Saving" disabled={choice.value === 'off' && !otherWords.trim()} onClick={save}>
            {choice.save}
          </Button>
        </div>
      )}
    </>
  );
}
