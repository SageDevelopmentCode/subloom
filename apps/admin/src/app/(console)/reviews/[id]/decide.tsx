'use client';

import { useState, useTransition } from 'react';

import review from '@/components/review/review.module.css';
import safety from '@/components/safety/safety.module.css';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { FOUND, WHYS, type Why, type WrongFact } from '@/lib/review-facts';
import { toggle } from '@mobile/lib/sub-options';

import { decideReview } from './actions';

type DecideProps = { id: string; sub: string; school: string; /** What this review can have wrong. */ options: WrongFact[]; /** What it does to their stars. */ stars: string };

/** Taking one off needs a wrong fact, and keeping it needs a reason. Each says what happens then. */
export function Decide({ id, sub, school, options, stars }: DecideProps) {
  const [answer, setAnswer] = useState<'removed' | 'stays' | null>(null);
  const [facts, setFacts] = useState<WrongFact[]>([]);
  const [why, setWhy] = useState<Why | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const ready = answer === 'removed' ? facts.length > 0 : answer === 'stays' && !!why;
  const save = () =>
    start(async () => {
      setProblem(null);
      setProblem(await decideReview(id, answer!, answer === 'removed' ? facts : [], answer === 'stays' ? why : null));
    });

  return (
    <>
      <fieldset className={safety.choices}>
        <legend className="sr-only">What you decide</legend>
        <label className={safety.choice}>
          <input type="radio" name="answer" checked={answer === 'removed'} onChange={() => setAnswer('removed')} />
          <span>
            <strong>Take it off, a fact is wrong</strong>
            <span className="muted">{stars}</span>
          </span>
        </label>
        <label className={safety.choice}>
          <input type="radio" name="answer" checked={answer === 'stays'} onChange={() => setAnswer('stays')} />
          <span>
            <strong>It stays</strong>
            <span className="muted">{school} never hears that {sub} asked.</span>
          </span>
        </label>
      </fieldset>
      {answer === 'removed' && (
        <fieldset className={`${safety.choices} ${review.plain}`}>
          <legend>Which fact is wrong?</legend>
          <div className={review.checks}>
            {options.map((fact) => (
              <label key={fact} className={review.check}>
                <input type="checkbox" checked={facts.includes(fact)} onChange={() => setFacts(toggle(facts, fact))} />
                <span>{FOUND[fact]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {answer === 'stays' && (
        <fieldset className={`${safety.choices} ${review.plain}`}>
          <legend>Why does it stay?</legend>
          {WHYS.map(({ value, label, then }) => (
            <label key={value} className={safety.choice}>
              <input type="radio" name="why" checked={why === value} onChange={() => setWhy(value)} />
              <span>
                <strong>{label}</strong>
                <span className="muted">{then}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {problem && <Problem>{problem}</Problem>}
      <div className={review.buttons}>
        <Button kind="primary" busy={busy} busyLabel="Saving" disabled={busy || !ready} onClick={save}>
          {answer === 'removed' ? 'Take it off and tell them both' : answer === 'stays' ? `Keep it and tell ${sub}` : 'Save'}
        </Button>
      </div>
      <p className="muted">
        {answer === 'removed' ? `${school} reads that it did nothing wrong. This can not be undone.` : answer === 'stays' ? `${sub} can not ask about this review again.` : 'A low rating alone is no reason to take one off.'}
      </p>
    </>
  );
}
