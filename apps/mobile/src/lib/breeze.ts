import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { cancelAnimation, Easing, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

/** How long one round of the clock takes. */
const ROUND = 48_000;

/**
 * Counts up by one each round for as long as the screen is open. It is the only thing that keeps running, and
 * everything that moves on its own reads it. With Reduce Motion on, it stays at 0.
 */
export function useBreeze(): SharedValue<number> {
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      if (still) return;
      // It carries on from where it stopped. Every wave looks the same one round later, so going back never shows.
      const from = clock.get() % 1;
      clock.set(from);
      clock.set(withRepeat(withTiming(from + 1, { duration: ROUND, easing: Easing.linear }), -1));
      return () => cancelAnimation(clock);
    }, [clock, still])
  );
  return clock;
}

/** From -1 to 1. `times` a round has to be a whole number, or it jumps when the round ends. */
export function wave(t: number, times: number, shift = 0): number {
  'worklet';
  return Math.sin((t * times + shift) * 2 * Math.PI);
}
