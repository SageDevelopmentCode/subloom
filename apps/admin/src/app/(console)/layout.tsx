import type { PropsWithChildren } from 'react';

import { signOut } from '@/app/sign-in/actions';
import { FlowerLogo } from '@/components/art/flower-logo';
import { Wordmark } from '@/components/art/wordmark';
import { NavLink } from '@/components/nav-link';
import { SubmitButton } from '@/components/ui/button';
import { emailsOff, env, isLocal } from '@/lib/env';
import { requireAdmin } from '@/lib/require-admin';
import { listWaiting } from '@/lib/todo';

import styles from './console.module.css';

export default async function ConsoleLayout({ children }: PropsWithChildren) {
  const { email } = await requireAdmin();
  const waiting = await listWaiting();

  return (
    <div className={styles.shell}>
      <header className={styles.side}>
        <div className={styles.brand}>
          <FlowerLogo width={38} height={38} />
          <Wordmark height={24} />
        </div>
        <nav aria-label="Main" className={styles.nav}>
          <NavLink href="/" icon="check" count={waiting.length}>
            To do
          </NavLink>
          <NavLink href="/schools" icon="school">
            Schools
          </NavLink>
          <NavLink href="/subs" icon="person">
            Subs
          </NavLink>
          <NavLink href="/activity" icon="bell">
            Activity
          </NavLink>
        </nav>
        <div className={styles.me}>
          {isLocal(new URL(env.supabaseUrl).hostname) && <p className={styles.local}>Test data on this computer</p>}
          {emailsOff() && <p className={styles.off}>Emails are off</p>}
          <p className="muted">{email}</p>
          <form action={signOut}>
            <SubmitButton kind="quiet" busyLabel="Signing out">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
