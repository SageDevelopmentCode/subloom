import type { ReactNode } from 'react';

import styles from './review.module.css';

/** Labels and what they answered. Anything empty says so. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className={styles.list}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || <span className="muted">Not yet</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
