import type { Beat } from '@/lib/opening';

/**
 * The "Sent!" moment, in milliseconds: the flowers from the sign-up path stand up, the last sprout
 * blooms, and it all lifts away. It waits a little first, while the screen slides in.
 */
export const SENT = {
  row: [260, 620],
  sprout: [340, 380],
  bloom: [880, 620],
  petals: [1040, 1800],
  words: [1080, 420],
  leave: [2900, 380],
} as const satisfies Record<string, Beat>;

// Kept only in memory, so opening the app again never plays it a second time.
let sent = false;

/** Call this once a sign-up has really been sent, right before the waiting screen opens. */
export function markSent() {
  sent = true;
}

export function justSent() {
  return sent;
}

export function clearSent() {
  sent = false;
}
