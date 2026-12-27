import 'expo-sqlite/localStorage/install';

import type { Moment } from '@/lib/moments';

// Not one of the school drafts, so signing out doesn't play them all again.
const keyOf = (userId: string) => `moments:${userId}`;

export function seenMoments(userId: string): string[] {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(keyOf(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : [];
    // eslint-disable-next-line no-restricted-syntax -- A damaged list only means seeing a flower open again.
  } catch {
    return [];
  }
}

/** Remembers them and returns the whole list. */
export function markMomentsSeen(userId: string, moments: readonly Moment[]): string[] {
  const seen = [...new Set([...seenMoments(userId), ...moments.map((moment) => moment.key)])];
  globalThis.localStorage?.setItem(keyOf(userId), JSON.stringify(seen));
  return seen;
}
