import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { Account } from '@/lib/account';
import { haptics } from '@/lib/haptics';
import { dueMoments, momentWords, newsOf, type Moment } from '@/lib/moments';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { partsDone, scoreOf } from '@/lib/profile';

/** Lets the screen finish sliding in, so nothing opens while they can't see it. */
const SETTLE = 380;

type Show = { playing: Moment[]; biggest: Moment | undefined };
const NOTHING: Show = { playing: [], biggest: undefined };

/**
 * What to celebrate on My profile. `waiting` is still to come, so the garden can hold its flowers back
 * until they are looking. `playing` has started. Only `biggest` moves, and when it ends nothing takes
 * its place: the rest is simply there.
 */
export function useMoments(account: Account) {
  const userId = account.profile.id;
  const [seen, setSeen] = useState(() => seenMoments(userId));
  const [{ playing, biggest }, setShow] = useState<Show>(NOTHING);
  const waiting = useMemo(() => dueMoments(account, seen), [account, seen]);
  const score = scoreOf(partsDone(account));

  useFocusEffect(
    useCallback(() => {
      if (waiting.length === 0) return;
      const timer = setTimeout(() => {
        setSeen(markMomentsSeen(userId, waiting));
        setShow({ playing: waiting, biggest: waiting[0] });
        // The full bloom buzzes and speaks for itself, as its flower opens.
        if (waiting[0].kind === 'standout') return;
        haptics.success();
        const biggest = waiting[0];
        const news = biggest.kind === 'vouched' || biggest.kind === 'checked';
        AccessibilityInfo.announceForAccessibility(news ? newsOf(waiting).map(({ title }) => `${title}.`).join(' ') : momentWords(biggest, score));
      }, SETTLE);
      return () => clearTimeout(timer);
    }, [waiting, userId, score])
  );

  // News is only new once. Coming back to the screen finds it in its usual place.
  useFocusEffect(useCallback(() => () => setShow(NOTHING), []));

  const finish = useCallback(() => setShow((now) => ({ ...now, biggest: undefined })), []);
  return { waiting, playing, biggest, finish };
}
