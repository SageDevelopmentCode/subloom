import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { stepsDone, stepsOf } from '@/lib/steps';

/** Lets the screen finish sliding in, so no flower opens while they can't see it. */
const SETTLE = 420;
const SAID: Record<string, string> = { Invite: 'You are connected', Interview: 'The interview is set', Check: 'The check is saved' };

/**
 * How many flowers to show on the path of one match. A new one is held back until they are looking, opens
 * once on this phone, and is simply there after that.
 */
export function useStepMoment(userId: string, match: Match): { shown: number; opening: boolean } {
  const matchId = match.id;
  const done = stepsDone(match);
  const said = SAID[stepsOf(match)[done - 1]] ?? 'One more step is done';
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
        AccessibilityInfo.announceForAccessibility(said);
      }, SETTLE);
      return () => clearTimeout(timer);
    }, [due, done, matchId, said, userId])
  );
  // Coming back finds it open.
  useFocusEffect(useCallback(() => () => setOpened(null), []));

  return { shown: due ? done - 1 : done, opening: opened === done };
}
