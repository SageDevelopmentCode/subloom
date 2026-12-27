'use client';

import { useEffect, useRef, useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import type { DecisionInput } from '@/lib/decide';
import { count } from '@/lib/format';
import { draftMessage, MESSAGE_MAX, NOTE_MAX, reasonsFor, type Decision, type Side } from '@/lib/review';
import { Tints } from '@mobile/constants/theme';
import { toggle } from '@mobile/lib/sub-options';

import styles from './review.module.css';

type DecideProps = {
  side: Side;
  signUp: { id: string; status: string; submittedAt: string; proof_by_video?: boolean; id_by_video: boolean };
  firstName: string;
  ticked: string[];
  /** How many things still have to be ticked before an approval. */
  left: number;
  decide: (input: DecisionInput) => Promise<string>;
};

/** The answer: approve, ask for more, or decline. Stays in reach while the page scrolls. */
export function Decide({ side, signUp, firstName, ticked, left, decide }: DecideProps) {
  const [asking, setAsking] = useState<Exclude<Decision, 'approved'> | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  // Null until the reviewer types, so picking reasons keeps filling it in.
  const [typed, setTyped] = useState<string | null>(null);
  const [privateNote, setPrivateNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const panel = useRef<HTMLElement>(null);

  // On a short window the open panel can end below the fold.
  useEffect(() => {
    if (asking) panel.current?.scrollIntoView({ block: 'nearest' });
  }, [asking]);

  const declined = signUp.status === 'declined';
  // Only subs can be taken off again: a reference can still answer after they are approved.
  const approved = signUp.status === 'approved';
  const off = approved ? 'Take off Subloom' : 'Decline';
  const offered = reasonsFor(side, signUp);
  const message = typed ?? (asking ? draftMessage(asking, reasons, side, approved) : '');

  function send(decision: Decision) {
    setProblem(null);
    start(async () => {
      const { id, submittedAt } = signUp;
      setProblem(await decide({ id, submittedAt, decision, reasons, checks: ticked, message, privateNote }));
    });
  }

  function ask(decision: Exclude<Decision, 'approved'> | null) {
    setAsking(decision);
    setProblem(null);
  }

  function pick(reason: string) {
    setReasons(toggle(reasons, reason));
    // An emptied message starts over. One they wrote is theirs to keep.
    if (!typed?.trim()) setTyped(null);
  }

  return (
    <section ref={panel} className={styles.decide} aria-label="Your answer">
      {asking && (
        <div className={styles.why}>
          <h2>{declined ? 'What should they do?' : 'What is wrong?'}</h2>
          <fieldset className={styles.reasons}>
            <legend className="sr-only">Reasons</legend>
            {offered.map((reason, index) => {
              const tint = Tints[index % Tints.length];
              return (
                <label key={reason.id} className={styles.reason}>
                  <input type="checkbox" checked={reasons.includes(reason.id)} onChange={() => pick(reason.id)} />
                  <span className={styles.reasonIcon} style={{ background: tint.bg, color: tint.ink }}>
                    <Icon name={reason.icon} size={20} />
                  </span>
                  {reason.label}
                </label>
              );
            })}
          </fieldset>
          <TextArea
            label={`Message to ${firstName}`}
            note="They see this in the app and in an email. Change anything you like."
            value={message}
            rows={3}
            maxLength={MESSAGE_MAX}
            onChange={(event) => setTyped(event.target.value)}
          />
          <TextArea
            label="Note for the team, if you want one"
            note="Only the team sees this. Leave out ID numbers and birthdays, because this is kept after the photos are deleted."
            value={privateNote}
            rows={1}
            maxLength={NOTE_MAX}
            onChange={(event) => setPrivateNote(event.target.value)}
          />
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      <div className={styles.buttons}>
        {asking ? (
          <>
            <Button
              kind={asking === 'declined' ? 'danger' : 'primary'}
              busy={busy}
              busyLabel={asking === 'declined' ? 'Saving' : 'Sending'}
              disabled={!message.trim()}
              onClick={() => send(asking)}>
              {asking === 'declined' ? `${off} and tell them` : `Send to ${firstName}`}
            </Button>
            <Button disabled={busy} onClick={() => ask(null)}>
              Back
            </Button>
          </>
        ) : declined ? (
          <Button kind="primary" onClick={() => ask('needs_more')}>
            Let them try again
          </Button>
        ) : approved ? (
          <Button kind="danger" onClick={() => ask('declined')}>
            {off}
          </Button>
        ) : (
          <>
            <Button kind="primary" busy={busy} busyLabel="Approving" disabled={left > 0} onClick={() => send('approved')}>
              Approve
            </Button>
            <Button disabled={busy} onClick={() => ask('needs_more')}>
              Ask for more
            </Button>
            <Button kind="danger" disabled={busy} onClick={() => ask('declined')}>
              Decline
            </Button>
            <p className="muted">{left > 0 ? `${count(left, 'thing')} left to tick` : 'Everything matches'}</p>
          </>
        )}
      </div>
    </section>
  );
}
