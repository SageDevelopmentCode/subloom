import type { PropsWithChildren } from 'react';

import { FlowerLogo } from './flower-logo';
import styles from './vouch.module.css';

export function Frame({ children }: PropsWithChildren) {
  return (
    <div className={styles.page}>
      <p className={styles.brand}>
        <FlowerLogo width={22} height={22} /> Subloom
      </p>
      {children}
    </div>
  );
}
