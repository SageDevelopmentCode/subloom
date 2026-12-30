import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useDays, useDaysNow } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { matchNews, requestNews } from '@/lib/match-moments';
import { useMatches } from '@/lib/matches';
import type { News } from '@/lib/moments';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { usePays } from '@/lib/pays';
import { dayNews, payNews } from '@/lib/shift-news';

/** Lets the screen finish sliding in, so nothing lands while they can't see it. */
const SETTLE = 380;

/**
 * News between a school and a sub, a day that needs one of them first. It stays until it is dealt with, but the bee only brings it once on
 * this phone. Until then it is held back, so it never shows before it arrives.
 */
export function useMatchNews(userId: string): { news: News[]; moving: string | null } {
  const { matches, requests } = useMatches();
  const { schoolDays, asks, subDays, marks } = useDays();
  const { pay, school } = usePays();
  const now = useDaysNow(60_000);
  const [seen, setSeen] = useState(() => seenMoments(userId));
  // Another screen can have shown something in the meantime.
  useFocusEffect(useCallback(() => setSeen(seenMoments(userId)), [userId]));
  const all = useMemo(
    () => [...dayNews({ schoolDays, asks, subDays, marks }, seen, now), ...payNews(pay, school, now), ...requestNews(requests), ...matchNews(matches ?? [], seen)],
    [schoolDays, asks, subDays, marks, pay, school, now, matches, requests, seen]
  );
  const [moving, setMoving] = useState<string | null>(null);
  const arriving = useMemo(() => all.filter(({ key }) => !seen.includes(key)), [all, seen]);

  useFocusEffect(
    useCallback(() => {
      if (arriving.length === 0) return;
      const timer = setTimeout(() => {
        setSeen(markMomentsSeen(userId, arriving));
        setMoving(arriving[0].key);
        if (arriving[0].kind === 'nobody') haptics.press();
        else haptics.success();
        AccessibilityInfo.announceForAccessibility(arriving.map(({ title }) => `${title}.`).join(' '));
      }, SETTLE);
      return () => clearTimeout(timer);
    }, [arriving, userId])
  );
  // Coming back to the screen finds it in its place.
  useFocusEffect(useCallback(() => () => setMoving(null), []));

  return { news: all.filter(({ key }) => seen.includes(key)), moving };
}
