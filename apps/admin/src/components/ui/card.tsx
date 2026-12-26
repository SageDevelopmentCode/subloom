import type { ComponentProps, PropsWithChildren } from 'react';

import type { IconName } from '@mobile/components/ui/icon-paths';

import { Icon } from './icon';
import styles from './ui.module.css';

export function Card({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={[styles.card, className].filter(Boolean).join(' ')} {...rest} />;
}

/** A small status pill. */
export function Badge({ tone, children }: PropsWithChildren<{ tone: 'done' | 'wait' | 'idle' | 'fix' }>) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}

/** Something worth stopping to read. */
export function Notice({ icon, children }: PropsWithChildren<{ icon: IconName }>) {
  return (
    <div className={styles.notice} role="status">
      <Icon name={icon} size={24} />
      <div className={styles.noticeText}>{children}</div>
    </div>
  );
}

/** Something went wrong. Sits next to the button that caused it. */
export function Problem({ children }: PropsWithChildren) {
  return (
    <div className={`${styles.notice} ${styles.problem}`} role="alert">
      <Icon name="alert" size={24} />
      <div className={styles.noticeText}>{children}</div>
    </div>
  );
}
