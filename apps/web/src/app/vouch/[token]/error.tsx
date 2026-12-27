'use client';

import { Frame } from '@/components/frame';
import { Message } from '@/components/message';
import styles from '@/components/vouch.module.css';

/** The server already told the team. See instrumentation.ts. */
export default function VouchError({ reset }: { reset: () => void }) {
  return (
    <Frame>
      <Message title="That did not load">
        <p>Your link still works. Try again in a minute.</p>
        <button type="button" className={styles.send} onClick={reset}>
          Try again
        </button>
      </Message>
    </Frame>
  );
}
