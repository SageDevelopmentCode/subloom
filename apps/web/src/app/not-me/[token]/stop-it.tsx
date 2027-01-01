'use client';

import { useState, useTransition } from 'react';

import { Message } from '@/components/message';
import styles from '@/components/vouch.module.css';

import { notMe } from './actions';

/** `before` and `after` are about the change. The rest is over. */
export type State = 'gone' | 'before' | 'after' | 'stopped' | 'frozen' | 'back';

const OVER: Record<Exclude<State, 'before' | 'after'>, { title: string; lines: [string, string?] }> = {
  gone: { title: 'This link has ended', lines: ['It works until 7 days after the change.'] },
  stopped: { title: 'We stopped it', lines: ['Your account keeps the old email.', 'We call the number on your account. You can close this page.'] },
  frozen: { title: 'Your account is closed for now', lines: ['Nobody can sign in, and your booked days stay.', 'We call the number on your account, and put your email back. You can close this page.'] },
  back: { title: 'Your email is back', lines: ['Sign in to the app with this email.'] },
};

export function StopIt({ token, now }: { token: string; now: State }) {
  const [state, setState] = useState(now);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();

  if (state !== 'before' && state !== 'after') {
    const { title, lines } = OVER[state];
    return (
      <Message title={title}>
        <p>{lines[0]}</p>
        {lines[1] && <p className="muted">{lines[1]}</p>}
      </Message>
    );
  }

  const stop = () =>
    start(async () => {
      setFailed(false);
      try {
        const next = await notMe(token);
        if (next === 'failed') setFailed(true);
        else setState(next);
        // eslint-disable-next-line no-restricted-syntax -- Only a lost connection. The server reports the rest itself.
      } catch {
        setFailed(true);
      }
    });

  return (
    <>
      <Message title="Was this not you?">
        <p>{state === 'before' ? 'Someone asked to move your account to a new email. It has not moved yet.' : 'Your account moved to a new email.'}</p>
        <p className="muted">{state === 'before' ? 'Press the button to stop it.' : 'Press the button to close the account. Nobody can sign in until we have talked to you.'} Then we call the number on your account.</p>
      </Message>
      <div className={styles.end}>
        {failed && (
          <p className={styles.problem} role="alert">
            That did not work. Try again.
          </p>
        )}
        <button type="button" className={styles.send} disabled={busy} aria-busy={busy} onClick={stop}>
          <span aria-live="polite">{busy ? 'One moment' : state === 'before' ? 'This was not me, stop it' : 'This was not me, close it'}</span>
        </button>
        <p className="muted">It was you? Then just close this page.</p>
      </div>
    </>
  );
}
