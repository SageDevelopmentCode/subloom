import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { CAN_RATIO, Drop, WateringCan } from '@/components/art/watering-can';
import { progress } from '@/lib/opening';

/** In milliseconds: the can crosses the week from Monday to Friday, then leaves. */
const CROSSES = [180, 900] as const;
const GOES = [1080, 320] as const;
export const WATER_LENGTH = 1500;

const CAN = 66;
/** The names of the rows come before the first day. */
const NAMES = 94;
const DROPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** When the water gets to a weekday, Monday being 0. */
export const waterReaches = (day: number) => CROSSES[0] + ((day + 0.5) / 5) * CROSSES[1] + 90;

/** A watering can that passes over the week once. It lies over the week, which stands up as the water reaches it. */
export function WeekWater({ width }: { width: number }) {
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(withTiming(WATER_LENGTH, { duration: WATER_LENGTH, easing: Easing.linear }));
  }, [clock]);
  const across = width - NAMES;
  const can = useAnimatedStyle(() => {
    const t = clock.get();
    const p = progress(t, CROSSES);
    const gone = Easing.in(Easing.quad)(progress(t, GOES));
    return {
      opacity: Math.min(p * 8, 1) * (1 - gone),
      transform: [{ translateX: NAMES + across * p }, { translateY: -4 * Math.sin(p * Math.PI * 3) - 22 * gone }, { rotate: '-24deg' }],
    };
  });
  if (still) return null;
  return (
    <View style={styles.over} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {DROPS.map((order) => (
        <Falling key={order} clock={clock} at={order / DROPS.length} across={across} />
      ))}
      <Animated.View style={[styles.can, can]}>
        <WateringCan width={CAN} height={CAN / CAN_RATIO} />
      </Animated.View>
    </View>
  );
}

function Falling({ clock, at, across }: { clock: SharedValue<number>; at: number; across: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), [CROSSES[0] + at * CROSSES[1] + 40, 300]);
    return { opacity: p === 0 || p === 1 ? 0 : 1, transform: [{ translateY: 62 * p * p }] };
  });
  return (
    <Animated.View style={[styles.drop, { left: NAMES + across * at }, style]}>
      <Drop width={7} height={9} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 2 },
  // The water comes out at its left edge.
  can: { position: 'absolute', left: 0, top: 2, transformOrigin: '10% 60%' },
  drop: { position: 'absolute', top: 44 },
});
