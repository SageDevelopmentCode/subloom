'use client';

import { useState, type PropsWithChildren } from 'react';

import { Decide } from '@/components/review/decide';
import { FileView } from '@/components/review/file-view';
import styles from '@/components/review/review.module.css';
import { Card, Notice } from '@/components/ui/card';
import { ADULT_CHECK, missingSubChecks, OFFENDER_CHECK, OFFENDER_SEARCH, personChecks, type Check } from '@/lib/review';
import { toggle } from '@mobile/lib/sub-options';

import { decide } from './actions';
import type { ReviewSub } from './page';

/** Who they are, whether they are safe, and the answer. The references go in between, as children. */
export function ReviewForm({ sub, children }: PropsWithChildren<{ sub: ReviewSub }>) {
  const [ticked, setTicked] = useState<string[]>([]);
  const file = (kind: string) => sub.files.find((one) => one.kind === kind);
  const deciding = sub.status === 'in_review';

  const tick = (check: Check) => (
    <label key={check.id} className={styles.check}>
      <input type="checkbox" checked={ticked.includes(check.id)} onChange={() => setTicked(toggle(ticked, check.id))} />
      <span>{check.label}</span>
    </label>
  );

  return (
    <div className={styles.review}>
      <Card className={styles.section}>
        <h2>Is it really {sub.firstName}?</h2>
        {sub.id_by_video ? (
          <Notice icon="video">
            No ID photos. They asked for a video call.{' '}
            {sub.phone ? <>Call {sub.firstName} on <a href={sub.phone.href}>{sub.phone.text}</a>.</> : 'There is no mobile number.'}
          </Notice>
        ) : (
          <div className={styles.photos}>
            <FileView file={file('id_front')} label="ID, front" />
            {file('id_back') && <FileView file={file('id_back')} label="ID, back" />}
            <FileView file={file('selfie')} label="Selfie" />
          </div>
        )}
        {deciding && (
          <div className={styles.checks}>
            <p className="muted">
              They typed <strong>{sub.name}</strong>. Today is {sub.today}.
            </p>
            {[...personChecks(sub), ADULT_CHECK].map(tick)}
          </div>
        )}
      </Card>

      {deciding && (
        <Card className={styles.section}>
          <h2>Are they safe with kids?</h2>
          <div className={styles.steps}>
            <p>
              <a href={OFFENDER_SEARCH} target="_blank" rel="noreferrer">
                Search the national list
              </a>{' '}
              for <strong>{sub.name}</strong>, ZIP {sub.zip}. Use the name on their ID.
            </p>
            {tick(OFFENDER_CHECK)}
          </div>
          <p className="muted">Many people share a name. Compare the photo and age before you decide.</p>
        </Card>
      )}

      {children}

      <Decide side="sub" signUp={sub} firstName={sub.firstName} ticked={ticked} left={missingSubChecks(sub, ticked).length} decide={decide} />
    </div>
  );
}
