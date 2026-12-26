'use client';

import { useLinkStatus } from 'next/link';
import type { ReactNode } from 'react';

import { useSettled } from '@mobile/lib/use-settled';

import styles from './ui.module.css';

/** Takes its color from the words around it, which also say what is happening. */
export function Spinner({ size = 20 }: { size?: number }) {
  return <span className={styles.spinner} style={{ width: size, height: size }} aria-hidden="true" />;
}

/** Goes inside a link. A spinner while the next page loads, and `children` the rest of the time. */
export function LinkSpinner({ size, children }: { size?: number; children?: ReactNode }) {
  const { pending } = useLinkStatus();
  return useSettled(pending) ? <Spinner size={size} /> : children;
}
