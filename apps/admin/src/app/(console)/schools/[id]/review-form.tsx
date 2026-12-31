'use client';

import { useState } from 'react';

import { Decide } from '@/components/review/decide';
import { FileView } from '@/components/review/file-view';
import styles from '@/components/review/review.module.css';
import { Card, Notice } from '@/components/ui/card';
import { missingChecks, paperChecks, personChecks, type Check } from '@/lib/review';
import { toggle } from '@mobile/lib/sub-options';

import { decide } from './actions';
import type { ReviewSchool } from './page';

export function ReviewForm({ school }: { school: ReviewSchool }) {
  const [ticked, setTicked] = useState<string[]>([]);

  const file = (kind: string) => school.files.find((one) => one.kind === kind);
  const declined = school.status === 'declined';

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

  const answer = (
    <Decide side="school" signUp={school} firstName={school.ownerFirstName} ticked={ticked} left={missingChecks(school, ticked).length} decide={decide} />
  );
  // Their papers are gone by then. What is left is taking them off.
  if (school.status === 'approved') return <div className={styles.review}>{answer}</div>;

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

      {answer}
    </div>
  );
}
