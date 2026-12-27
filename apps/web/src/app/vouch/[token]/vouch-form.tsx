'use client';

import { useId, useRef, useState, useTransition } from 'react';

import { Message } from '@/components/message';
import { Sunflower } from '@/components/sunflower';
import styles from '@/components/vouch.module.css';
import { VOUCH_QUESTIONS } from '@mobile/lib/profile-options';
import { checkPhone, formatPhone } from '@mobile/lib/validate';

import { sendAnswer, type Sent } from './actions';

const FACES = [
  { value: 'yes', label: 'Yes', mouth: 'M8 14c2 3 6 3 8 0' },
  { value: 'somewhat', label: 'Somewhat', mouth: 'M8.500 15h7' },
  { value: 'no', label: 'No', mouth: 'M8 16c2-3 6-3 8 0' },
] as const;

type Props = { token: string; sub: string; name: string; job: string };
type Side = 'questions' | 'concern' | 'unknown';

export function VouchForm({ token, sub, name, job }: Props) {
  const first = sub.split(/\s+/)[0];
  const [side, setSide] = useState<Side>('questions');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [checked, setChecked] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  if (sent === 'thanks') {
    return (
      <Message title={`Thank you, ${name.split(/\s+/)[0]}`} bloom={side === 'questions'}>
        <p>{side === 'concern' ? 'Someone from our team will call you.' : 'That helps schools and kids.'}</p>
        <p className="muted">{first} will not see your answers. You can close this page.</p>
      </Message>
    );
  }
  if (sent === 'answered' || sent === 'gone') {
    return (
      <Message title={sent === 'answered' ? 'You already answered' : 'This link has ended'}>
        <p>{sent === 'answered' ? 'Thank you. There is nothing more to do.' : `Ask ${first} to send you a new one.`}</p>
      </Message>
    );
  }

  const missing = VOUCH_QUESTIONS.filter(({ value }) => !answers[value]);
  const wrongPhone = side === 'concern' ? checkPhone(phone) : null;

  function send() {
    setChecked(true);
    if (side === 'questions' && missing.length > 0) {
      form.current?.querySelector<HTMLInputElement>(`input[name="${missing[0].value}"]`)?.focus();
      return;
    }
    if (wrongPhone) {
      form.current?.querySelector<HTMLInputElement>('input[type="tel"]')?.focus();
      return;
    }
    start(async () => {
      try {
        setSent(await sendAnswer({ token, knows: side !== 'unknown', concern: side === 'concern', answers: side === 'unknown' ? {} : answers, note, phone }));
        // eslint-disable-next-line no-restricted-syntax -- Only a lost connection. The server reports the rest itself.
      } catch {
        setSent('failed');
      }
    });
  }

  function open(next: Side) {
    setSide(next);
    setChecked(false);
    setSent(null);
  }

  return (
    <form
      ref={form}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}>
      <header className={styles.head}>
        <span className={styles.face}>
          <Sunflower size={56} />
        </span>
        <div>
          <h1>{side === 'concern' ? 'We will call you' : side === 'unknown' ? `You do not know ${first}?` : `How is ${sub} with kids?`}</h1>
          <p className="muted">{job}</p>
        </div>
      </header>

      {side === 'questions' && (
        <>
          <div className={styles.card}>
            <div className={styles.key} aria-hidden="true">
              {FACES.map(({ value, label }) => (
                <span key={value}>{label}</span>
              ))}
            </div>
            {VOUCH_QUESTIONS.map((question) => (
              <Question
                key={question.value}
                name={question.value}
                label={question.label}
                value={answers[question.value]}
                missing={checked && !answers[question.value]}
                onPick={(said) => setAnswers({ ...answers, [question.value]: said })}
              />
            ))}
          </div>
          {checked && missing.length > 0 && (
            <p className={styles.problem} role="alert">
              {missing.length === 1 ? 'One more to answer.' : `${missing.length} more to answer.`}
            </p>
          )}
          <Words label="Anything to add?" hint="Optional" value={note} onChange={setNote} />
          <button type="button" className={styles.concern} onClick={() => open('concern')}>
            Safety concern? Ask us to call
          </button>
        </>
      )}

      {side === 'concern' && (
        <>
          <p className={styles.urgent}>If a child is in danger right now, call 911 first.</p>
          <Phone value={phone} problem={checked ? wrongPhone : null} onChange={setPhone} />
          <Words label="What worries you?" hint="Optional" value={note} onChange={setNote} />
        </>
      )}

      {side === 'unknown' && <p>Tell us, and we will ask {first} about this job.</p>}

      <p className={styles.private}>{first} will not see your answers.</p>

      {sent === 'failed' && (
        <p className={styles.problem} role="alert">
          That did not send. Your answers are still here. Try again.
        </p>
      )}
      <div className={styles.end}>
        <button type="submit" className={styles.send} disabled={busy} aria-busy={busy}>
          <span aria-live="polite">{busy ? 'Sending' : side === 'concern' ? 'Ask for a call' : side === 'unknown' ? `I do not know ${first}` : 'Send'}</span>
        </button>
        {side === 'questions' ? (
          <button type="button" className={styles.quiet} onClick={() => open('unknown')}>
            I do not know this person
          </button>
        ) : (
          <button type="button" className={styles.quiet} disabled={busy} onClick={() => open('questions')}>
            Back to the questions
          </button>
        )}
      </div>
    </form>
  );
}

type QuestionProps = { name: string; label: string; value: string | undefined; missing: boolean; onPick: (value: string) => void };

function Question({ name, label, value, missing, onPick }: QuestionProps) {
  return (
    <fieldset className={`${styles.question} ${missing ? styles.missing : ''}`}>
      <legend>{label}</legend>
      <span className={styles.faces}>
        {FACES.map((face) => (
          <label key={face.value} className={styles.pick}>
            <input type="radio" name={name} value={face.value} checked={value === face.value} onChange={() => onPick(face.value)} />
            <span className="sr-only">{face.label}</span>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={`M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0${face.mouth}M9 9v.6M15 9v.6`} />
            </svg>
          </label>
        ))}
      </span>
    </fieldset>
  );
}

type WordsProps = { label: string; hint: string; value: string; onChange: (value: string) => void };

function Words({ label, hint, value, onChange }: WordsProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} <span className="muted">{hint}</span>
      </label>
      <textarea id={id} rows={2} maxLength={1000} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function Phone({ value, problem, onChange }: { value: string; problem: string | null; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Your mobile number</label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="(555) 010-0142"
        value={value}
        aria-invalid={!!problem}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => onChange(formatPhone(event.target.value))}
      />
      {problem && (
        <p id={`${id}-problem`} className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
