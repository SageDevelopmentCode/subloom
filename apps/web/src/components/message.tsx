import type { ReactNode } from 'react';

import { Sunflower } from './sunflower';
import styles from './vouch.module.css';

/** A page with one thing to say. `bloom` is for good news. */
export function Message({ title, bloom, children }: { title: string; bloom?: boolean; children: ReactNode }) {
  return (
    <div className={styles.message} role="status">
      <Sunflower size={132} headClass={bloom ? styles.bloom : undefined} />
      <h1>{title}</h1>
      {children}
    </div>
  );
}
