'use client';

import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/card';

import { startSetup, type Setup } from '../actions';
import styles from '../sign-in.module.css';
import { CodeForm } from './code-form';

/** First time only: pairs an authenticator app. */
export function SetupForm() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, start] = useTransition();

  return (
    <div className={styles.stack}>
      <div className={styles.heading}>
        <h1>Add your authenticator</h1>
        <p className="muted">
          This site shows people&apos;s IDs, so it needs a second lock. Use the Passwords app on iPhone, Google Authenticator or 1Password.
        </p>
      </div>
      {setup && 'qr' in setup ? (
        <>
          <img className={styles.qr} src={setup.qr} alt="QR code to scan with your authenticator app" />
          <p className="muted">
            Can&apos;t scan it? Type this key instead: <span className={styles.secret}>{setup.secret}</span>
          </p>
          <CodeForm />
        </>
      ) : (
        <>
          {setup && <Problem>{setup.problem}</Problem>}
          <Button
            kind="primary"
            wide
            busy={busy}
            busyLabel="Getting your code"
            onClick={() => start(async () => setSetup(await startSetup()))}>
            Show my QR code
          </Button>
        </>
      )}
    </div>
  );
}
