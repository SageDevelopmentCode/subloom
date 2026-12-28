import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { haptics } from '@/lib/haptics';
import { matchNews } from '@/lib/match-moments';
import { useMatches } from '@/lib/matches';
import type { News } from '@/lib/moments';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';

/** Lets the screen finish sliding in, so nothing lands while they can't see it. */
const SETTLE = 380;

/**
 * News between a school and a sub. It stays until it is dealt with, but the bee only brings it once on
 * this phone. Until then it is held back, so it never shows before it arrives.
 */
export function useMatchNews(userId: string): { news: News[]; moving: string | null } {
  const { matches } = useMatches();
  const all = useMemo(() => matchNews(matches ?? [], seenMoments(userId)), [matches, userId]);
  const [seen, setSeen] = useState(() => seenMoments(userId));
  const [moving, setMoving] = useState<string | null>(null);
  const arriving = useMemo(() => all.filter(({ key }) => !seen.includes(key)), [all, seen]);

  useFocusEffect(
    useCallback(() => {
      if (arriving.length === 0) return;
      const timer = setTimeout(() => {
        setSeen(markMomentsSeen(userId, arriving));
        setMoving(arriving[0].key);
        haptics.success();
        AccessibilityInfo.announceForAccessibility(arriving.map(({ title }) => `${title}.`).join(' '));
      }, SETTLE);
      return () => clearTimeout(timer);
    }, [arriving, userId])
  );
  // Coming back to the screen finds it in its place.
  useFocusEffect(useCallback(() => () => setMoving(null), []));

  return { news: all.filter(({ key }) => seen.includes(key)), moving };
}
