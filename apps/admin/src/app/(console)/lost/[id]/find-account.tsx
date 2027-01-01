'use client';

import { useState, useTransition } from 'react';

import review from '@/components/review/review.module.css';
import { Button, TextButton } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { findAccounts, pickAccount, type Found } from '@/lib/lost-actions';
import { formatPhone } from '@mobile/lib/validate';

/** For an old email that was typed wrong or forgotten. */
export function FindAccount({ id, change }: { id: string; /** There is one already. */ change?: boolean }) {
  const [open, setOpen] = useState(!change);
  const [words, setWords] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  if (!open) {
    return (
      <p className={review.line}>
        <TextButton onClick={() => setOpen(true)}>This is not the right account</TextButton>
      </p>
    );
  }
  const look = () =>
    start(async () => {
      setProblem(null);
      const list = await findAccounts(words);
      setFound(list);
      if (!list) setProblem('We could not look. Try again.');
    });
  const pick = (person: string) =>
    start(async () => {
      const wrong = await pickAccount(id, person);
      setProblem(wrong);
      if (!wrong) {
        setFound(null);
        setWords('');
        setOpen(!change);
      }
    });

  return (
    <div className={`${review.section} ${review.line}`}>
      <form
        className={review.section}
        onSubmit={(event) => {
          event.preventDefault();
          look();
        }}>
        <Field label="Name, email or phone number" type="search" value={words} minLength={3} required onChange={(event) => setWords(event.target.value)} />
        <div className={review.buttons}>
          <Button type="submit" busy={busy} busyLabel="Looking">
            Find the account
          </Button>
        </div>
      </form>
      {found?.length === 0 && <p className="muted">Nobody found. Try fewer letters.</p>}
      {found && found.length > 0 && (
        <ul className={review.history}>
          {found.map(({ id: person, name, side, place, email, phone }) => (
            <li key={person}>
              <strong>{name ?? 'No name yet'}</strong>
              <span className="muted">{[side === 'school' ? place : 'Sub', email, phone && formatPhone(phone)].filter(Boolean).join(' · ')}</span>
              <span>
                <TextButton disabled={busy} onClick={() => pick(person)} aria-label={`Use the account of ${name ?? email}`}>
                  Use this one
                </TextButton>
              </span>
            </li>
          ))}
        </ul>
      )}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
