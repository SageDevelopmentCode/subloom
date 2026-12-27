import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

import { takeChanged } from '@/lib/just-changed';

/** Goes up to 1 and back once, when a save has just changed the part of the profile with this name. */
export function useGlow(name: string): SharedValue<number> {
  const glow = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      if (takeChanged(name)) glow.set(withDelay(240, withSequence(withTiming(1, { duration: 160 }), withDelay(520, withTiming(0, { duration: 520 })))));
    }, [glow, name])
  );
  return glow;
}
