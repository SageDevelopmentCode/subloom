'use client';

import { useActionState } from 'react';

import { SubmitButton } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { Field } from '@/components/ui/field';

import { checkAuthenticator, signOut } from '../actions';
import styles from '../sign-in.module.css';

export function CodeForm({ title, lead }: { title?: string; lead?: string }) {
  const [problem, action] = useActionState(checkAuthenticator, null);
  return (
    <div className={styles.stack}>
      <form action={action} className={styles.stack}>
        {title && (
          <div className={styles.heading}>
            <h1>{title}</h1>
            <p className="muted">{lead}</p>
          </div>
        )}
        <Field code label="Code from your authenticator" name="code" required autoFocus />
        {problem && <Problem>{problem}</Problem>}
        <SubmitButton kind="primary" wide busyLabel="Checking">
          Open the console
        </SubmitButton>
      </form>
      <form action={signOut}>
        <SubmitButton kind="quiet" busyLabel="Starting over">
          Start over
        </SubmitButton>
      </form>
    </div>
  );
}
