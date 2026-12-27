'use client';

import { useState, useTransition } from 'react';

import { Facts } from '@/components/review/facts';
import { FileView } from '@/components/review/file-view';
import styles from '@/components/review/review.module.css';
import { Button } from '@/components/ui/button';
import { Badge, Problem } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { CREDENTIAL_REASONS, MESSAGE_MAX } from '@/lib/review';

import { answerCredential } from './actions';

export type CredentialToCheck = {
  id: string;
  name: string;
  title: string | null;
  number: string | null;
  goodUntil: string | null;
  sent: string;
  state: 'added' | 'waiting' | 'checked' | 'not_confirmed' | 'expired';
  status: string;
  note: string | null;
  file: { id: string; isPdf: boolean } | null;
  deleted: string | null;
};

const STATES = {
  waiting: { label: 'To check', tone: 'wait' },
  checked: { label: 'Checked', tone: 'done' },
  not_confirmed: { label: 'Could not confirm', tone: 'fix' },
  added: { label: 'Nothing to check', tone: 'idle' },
  expired: { label: 'Past its date', tone: 'idle' },
} as const;

/** One card or certificate. The sub sees the answer in the app, and the reason when we could not confirm it. */
export function CredentialCard({ credential, subName }: { credential: CredentialToCheck; subName: string }) {
  const [changing, setChanging] = useState(false);
  const [saying, setSaying] = useState(false);
  const [note, setNote] = useState(credential.note ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const state = STATES[credential.state];
  const waiting = credential.status === 'waiting';

  function answer(decision: 'checked' | 'not_confirmed') {
    setProblem(null);
    start(async () => {
      const wrong = await answerCredential({ credential: credential.id, decision, note: decision === 'checked' ? '' : note });
      setProblem(wrong);
      if (wrong) return;
      setChanging(false);
      setSaying(false);
    });
  }

  return (
    <div className={styles.person}>
      <h3>
        {credential.name} <Badge tone={state.tone}>{state.label}</Badge>
      </h3>
      {credential.file && <FileView file={credential.file} label="Photo of it" />}
      <div>
        <Facts
          rows={[
            ['Name on ID', subName],
            ...(credential.title ? ([['Details', credential.title]] as [string, string][]) : []),
            ['Number', credential.number ?? <span className="muted">Not given</span>],
            ['Good until', credential.goodUntil ?? <span className="muted">No date</span>],
            ['Sent', credential.sent],
            ...(credential.deleted ? ([['Photo', credential.deleted]] as [string, string][]) : []),
          ]}
        />
      </div>
      {credential.status === 'not_confirmed' && credential.note && !saying && <p>We told them: “{credential.note}”</p>}

      {(waiting || changing) && !saying && (
        <div className={styles.buttons}>
          <Button kind="primary" busy={busy} busyLabel="Saving" onClick={() => answer('checked')}>
            Checked
          </Button>
          <Button disabled={busy} onClick={() => setSaying(true)}>
            Could not confirm
          </Button>
          {changing && (
            <Button kind="quiet" disabled={busy} onClick={() => setChanging(false)}>
              Back
            </Button>
          )}
        </div>
      )}
      {!waiting && !changing && credential.status !== 'added' && <Button onClick={() => setChanging(true)}>Change</Button>}

      {saying && (
        <>
          <div className={styles.outcomes} role="group" aria-label="Start with a reason">
            {CREDENTIAL_REASONS.map((reason) => (
              <Button key={reason.id} disabled={busy} onClick={() => setNote(reason.fix)}>
                {reason.label}
              </Button>
            ))}
          </div>
          <TextArea
            label="What should they do?"
            note={`${subName.split(' ')[0]} sees this in the app.`}
            value={note}
            rows={3}
            maxLength={MESSAGE_MAX}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className={styles.buttons}>
            <Button kind="primary" busy={busy} busyLabel="Saving" disabled={!note.trim()} onClick={() => answer('not_confirmed')}>
              Save
            </Button>
            <Button disabled={busy} onClick={() => setSaying(false)}>
              Back
            </Button>
          </div>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
    </div>
  );
}
