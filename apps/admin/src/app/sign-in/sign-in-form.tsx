'use client';

import { useActionState } from 'react';

import { SubmitButton, TextButton } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';
import { Field } from '@/components/ui/field';

import { signIn, type SignInState } from './actions';
import styles from './sign-in.module.css';

const START: SignInState = { step: 'email', email: '', problem: null };

export function SignInForm() {
  const [state, action] = useActionState(signIn, START);

  if (state.step === 'email') {
    return (
      <form key="email" action={action} className={styles.stack}>
        <div className={styles.heading}>
          <h1>Sign in</h1>
          <p className="muted">We email you a code. No password.</p>
        </div>
        <Field label="Your email" name="email" type="email" autoComplete="email" defaultValue={state.email} required autoFocus />
        {state.problem && <Problem>{state.problem}</Problem>}
        <SubmitButton kind="primary" wide busyLabel="Sending your code">
          Send my code
        </SubmitButton>
      </form>
    );
  }

  return (
    <form key="code" action={action} className={styles.stack}>
      <div className={styles.heading}>
        <h1>Check your email</h1>
        <p className="muted">If {state.email} is on the team, a 6-digit code is on its way.</p>
      </div>
      <Field code label="Code from your email" name="code" required autoFocus />
      {state.problem && <Problem>{state.problem}</Problem>}
      <SubmitButton kind="primary" wide name="do" value="check" busyLabel="Checking">
        Continue
      </SubmitButton>
      <div className={styles.quiet}>
        <SubmitButton kind="quiet" name="do" value="again" formNoValidate busyLabel="Sending">
          Send a new code
        </SubmitButton>
        <TextButton onClick={() => window.location.reload()}>Use another email</TextButton>
      </div>
    </form>
  );
}
