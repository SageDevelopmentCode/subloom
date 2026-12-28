import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';

/** Lets the screen finish sliding in, so no flower opens while they can't see it. */
const SETTLE = 420;
const SAID = ['', 'You are connected', 'The interview is set', 'The check is saved', 'One more step is done'];

/**
 * How many flowers to show on the path of one match. A new one is held back until they are looking, opens
 * once on this phone, and is simply there after that.
 */
export function useStepMoment(userId: string, matchId: string, done: number): { shown: number; opening: boolean } {
  const [seen, setSeen] = useState(() => seenMoments(userId));
  const [opened, setOpened] = useState<number | null>(null);
  const key = `step:${matchId}:${done}`;
  const due = done > 0 && !seen.includes(key);

  useFocusEffect(
    useCallback(() => {
      if (!due) return;
      const timer = setTimeout(() => {
        // The ones before it are not worth a moment of their own anymore.
        setSeen(markMomentsSeen(userId, Array.from({ length: done }, (_, i) => ({ key: `step:${matchId}:${i + 1}` }))));
        setOpened(done);
        haptics.success();
        AccessibilityInfo.announceForAccessibility(SAID[done] ?? '');
      }, SETTLE);
      return () => clearTimeout(timer);
    }, [due, done, matchId, userId])
  );
  // Coming back finds it open.
  useFocusEffect(useCallback(() => () => setOpened(null), []));

  return { shown: due ? done - 1 : done, opening: opened === done };
}
