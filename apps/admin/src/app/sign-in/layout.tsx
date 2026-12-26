import type { PropsWithChildren } from 'react';

import { WateringScene } from '@/components/art/watering-scene';
import { Wordmark } from '@/components/art/wordmark';

import styles from './sign-in.module.css';

export default function SignInLayout({ children }: PropsWithChildren) {
  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.scene}>
          <Wordmark width={150} />
          <WateringScene width="100%" />
        </div>
        <div className={styles.body}>{children}</div>
      </div>
      <p className="muted">Only the Subloom team can sign in here.</p>
    </main>
  );
}
