'use client';

import { useState, useTransition } from 'react';

import review from '@/components/review/review.module.css';
import safety from '@/components/safety/safety.module.css';
import { Button, TextButton } from '@/components/ui/button';
import { Notice, Problem } from '@/components/ui/card';
import { decideLostEmail, type LostAnswer } from '@/lib/lost-actions';
import { toggle } from '@mobile/lib/sub-options';

type DecideProps = {
  id: string;
  account: { id: string; name: string; /** Ready to read. */ phone: string | null; /** It changed in the last 30 days. */ newPhone: boolean; onTeam: boolean } | null;
  unreached: boolean;
};
type Answer = LostAnswer['answer'];

/** Nobody gets an account without all three checks. The database asks for them again. */
export function Decide({ id, account, unreached }: DecideProps) {
  const [checks, setChecks] = useState<string[]>([]);
  const [how, setHow] = useState<'phone' | 'video' | null>(null);
  const [asking, setAsking] = useState<Answer | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const sure = !!account && checks.includes('name') && checks.includes('selfie') && !!how;
  const now = how === 'phone' && !account?.newPhone;
  const save = (answer: Answer) => {
    setProblem(null);
    setAsking(answer);
    start(async () => {
      const wrong = await decideLostEmail({ id, account: account?.id ?? null, answer, how: answer === 'yes' ? how : null, checks: answer === 'yes' ? [...checks, 'talked'] : [] });
      setProblem(wrong);
      if (!wrong) setAsking(null);
    });
  };

  if (account?.onTeam) return <Notice icon="shield">This is someone on our team. Their email is never changed here.</Notice>;
  return (
    <>
      {account && (
        <>
          <div className={review.checks}>
            <label className={review.check}>
              <input type="checkbox" checked={checks.includes('name')} onChange={() => setChecks(toggle(checks, 'name'))} />
              <span>The ID says {account.name}</span>
            </label>
            <label className={review.check}>
              <input type="checkbox" checked={checks.includes('selfie')} onChange={() => setChecks(toggle(checks, 'selfie'))} />
              <span>The selfie is the person on the ID</span>
            </label>
          </div>
          <fieldset className={safety.choices}>
            <legend className="sr-only">How you talked to them</legend>
            {account.phone && (
              <label className={safety.choice}>
                <input type="radio" name="how" checked={how === 'phone'} onChange={() => setHow('phone')} />
                <span>
                  <strong>I called {account.phone}, and they knew the answers</strong>
                  <span className="muted">{account.newPhone ? 'This number is new. The email changes in 24 hours, so the old one can say no.' : 'The email changes right away.'}</span>
                </span>
              </label>
            )}
            <label className={safety.choice}>
              <input type="radio" name="how" checked={how === 'video'} onChange={() => setHow('video')} />
              <span>
                <strong>I saw them on a video call, with the ID in hand</strong>
                <span className="muted">The email changes in 24 hours, so the old one can say no.</span>
              </span>
            </label>
          </fieldset>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
      {asking === 'no' ? (
        <>
          <Notice icon="alert">They get an email that we could not confirm it, and can try again. Nothing changes, and we do not say if there is an account.</Notice>
          <div className={review.buttons}>
            <Button kind="danger" busy={busy} busyLabel="Saving" onClick={() => save('no')}>
              Say no
            </Button>
            <TextButton disabled={busy} onClick={() => setAsking(null)}>
              Not yet
            </TextButton>
          </div>
        </>
      ) : (
        <>
          <div className={review.buttons}>
            {account && (
              <Button kind="primary" busy={busy && asking === 'yes'} busyLabel="Saving" disabled={busy || !sure} onClick={() => save('yes')}>
                {sure && !now ? 'It is them, change it in 24 hours' : 'It is them, change the email'}
              </Button>
            )}
            {!unreached && (
              <Button busy={busy && asking === 'unreached'} busyLabel="Saving" disabled={busy} onClick={() => save('unreached')}>
                I could not reach them
              </Button>
            )}
            <Button disabled={busy} onClick={() => setAsking('no')}>
              Say no
            </Button>
          </div>
          <p className="muted">
            {sure
              ? 'All their phones are signed out, and the old email gets a warning.'
              : account
                ? 'Tick both checks and how you talked to them first. Not sure? Say no. They can try again.'
                : 'Without an account there is nothing to change.'}
          </p>
        </>
      )}
    </>
  );
}
