import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Easing, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import type { Standing } from '@/lib/bench';

/**
 * How someone's flower stands: open, closed while they are paused, or hanging once their check ran out. A
 * change waits until someone is looking, and then the flower moves to it.
 */
export function useStanding(how: Standing, wait = 120): { up: SharedValue<number>; closed: SharedValue<number> } {
  const still = useReducedMotion();
  const stands = how === 'ran_out' ? 0 : 1;
  const shut = ['paused', 'away', 'unavailable'].includes(how) ? 1 : 0;
  const up = useSharedValue(stands);
  const closed = useSharedValue(shut);
  useFocusEffect(
    useCallback(() => {
      const go = (value: SharedValue<number>, target: number) => {
        if (value.get() === target) return;
        value.set(still ? target : withDelay(wait, withTiming(target, { duration: 620, easing: Easing.inOut(Easing.cubic) })));
      };
      go(up, stands);
      go(closed, shut);
    }, [up, closed, stands, shut, still, wait])
  );
  return { up, closed };
}
