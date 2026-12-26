'use client';

import { useEffect, useRef, useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Card, Notice, Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { count } from '@/lib/format';
import { draftMessage, MESSAGE_MAX, missingChecks, NOTE_MAX, paperChecks, personChecks, REASONS, type Check, type Decision } from '@/lib/review';
import { Tints } from '@mobile/constants/theme';

import { decide } from './actions';
import { FileView } from './file-view';
import type { ReviewSchool } from './page';
import styles from './review.module.css';

export function ReviewForm({ school }: { school: ReviewSchool }) {
  const [ticked, setTicked] = useState<string[]>([]);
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

  const file = (kind: string) => school.files.find((one) => one.kind === kind);
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((other) => other !== id) : [...list, id]);
  const left = missingChecks(school, ticked).length;
  const message = typed ?? (asking ? draftMessage(asking, reasons) : '');
  const declined = school.status === 'declined';

  function send(decision: Decision) {
    setProblem(null);
    start(async () => {
      setProblem(
        await decide({ schoolId: school.id, submittedAt: school.submittedAt, decision, reasons, checks: ticked, message, privateNote })
      );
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

  const tick = (check: Check) => (
    <label key={check.id} className={styles.check}>
      <input type="checkbox" checked={ticked.includes(check.id)} onChange={() => setTicked(toggle(ticked, check.id))} />
      <span>{check.label}</span>
    </label>
  );
  const call = (why: string) => (
    <Notice icon="video">
      {why} {school.phone ? <>Call {school.ownerFirstName} on <a href={school.phone.href}>{school.phone.text}</a>.</> : 'There is no mobile number.'}
    </Notice>
  );

  return (
    <div className={styles.review}>
      <Card className={styles.section}>
        <h2>Is the school real?</h2>
        {school.proof_by_video ? (
          <>
            {call('No paper. They asked for a video tour.')}
            {!declined && paperChecks(school).map(tick)}
          </>
        ) : (
          <div className={styles.paper}>
            <FileView tall file={file('proof')} label={school.paperName} />
            <table className={styles.compare}>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">What to check</span>
                  </th>
                  <th scope="col">They typed</th>
                  {!declined && <th scope="col">On the paper</th>}
                </tr>
              </thead>
              <tbody>
                {paperChecks(school).map((check) => (
                  <tr key={check.id}>
                    <th scope="row">{check.label}</th>
                    <td>{school.typed[check.id]}</td>
                    {!declined && (
                      <td className={styles.tick}>
                        <label className={styles.check}>
                          <input
                            type="checkbox"
                            checked={ticked.includes(check.id)}
                            onChange={() => setTicked(toggle(ticked, check.id))}
                            aria-label={check.id === 'date' ? 'The paper is still current' : `${check.label} matches the paper`}
                          />
                          <span>{check.id === 'date' ? 'Current' : 'Matches'}</span>
                        </label>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className={styles.section}>
        <h2>Is it really {school.ownerFirstName}?</h2>
        {school.id_by_video ? (
          call('No ID photos. They asked for a video call.')
        ) : (
          <div className={styles.photos}>
            <FileView file={file('id_front')} label="ID, front" />
            {file('id_back') && <FileView file={file('id_back')} label="ID, back" />}
            <FileView file={file('selfie')} label="Selfie" />
          </div>
        )}
        {!declined && (
          <div className={styles.checks}>
            {!school.id_by_video && (
              <p className="muted">
                They typed <strong>{school.typed.owner.split(' · ')[0]}</strong>
              </p>
            )}
            {personChecks(school).map(tick)}
          </div>
        )}
      </Card>

      <section ref={panel} className={styles.decide} aria-label="Your answer">
        {asking && (
          <div className={styles.why}>
            <h2>{declined ? 'What should they do?' : 'What is wrong?'}</h2>
            <fieldset className={styles.reasons}>
              <legend className="sr-only">Reasons</legend>
              {REASONS.filter((reason) => reason.when(school)).map((reason, index) => {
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
              label={`Message to ${school.ownerFirstName}`}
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
                busyLabel={asking === 'declined' ? 'Declining' : 'Sending'}
                disabled={!message.trim()}
                onClick={() => send(asking)}>
                {asking === 'declined' ? 'Decline and tell them' : 'Send to owner'}
              </Button>
              <Button disabled={busy} onClick={() => ask(null)}>
                Back
              </Button>
            </>
          ) : declined ? (
            <Button kind="primary" onClick={() => ask('needs_more')}>
              Let them try again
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
    </div>
  );
}
