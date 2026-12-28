import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { ButterflyBody, ButterflyWings } from '@/components/art/butterfly';
import { wave } from '@/lib/breeze';

const SIZE = { width: 34, height: 29 };
const FLIGHT = 1300;
/** Long enough for the flower it is leaving to open. */
const LINGER = 850;

export type Spot = { x: number; y: number };

type ButterflyProps = {
  clock: SharedValue<number>;
  /** The top of each plant, from left to right. */
  tops: readonly Spot[];
  /** The plant to wait at. With none, it wanders between them all. */
  at: number | null;
};

/** Hovers by the plant that comes next, and flies over when that changes. */
export function Butterfly({ clock, tops, at }: ButterflyProps) {
  const goal = tops[at ?? 0];
  const x = useSharedValue(goal.x);
  const y = useSharedValue(goal.y);
  const lift = useSharedValue(0);
  const roam = useSharedValue(at === null ? 1 : 0);

  useEffect(() => {
    const fly = (to: number) => withDelay(LINGER, withTiming(to, { duration: FLIGHT, easing: Easing.inOut(Easing.cubic) }));
    if (roam.get() !== (at === null ? 1 : 0)) roam.set(fly(at === null ? 1 : 0));
    if (at === null || (x.get() === goal.x && y.get() === goal.y)) return;
    x.set(fly(goal.x));
    y.set(fly(goal.y));
    lift.set(
      withDelay(
        LINGER,
        withSequence(
          withTiming(1, { duration: FLIGHT / 2, easing: Easing.out(Easing.sin) }),
          withTiming(0, { duration: FLIGHT / 2, easing: Easing.in(Easing.sin) })
        )
      )
    );
  }, [at, goal.x, goal.y, x, y, lift, roam]);

  // With fewer plants than stops, it waits longer at the last one.
  const xs = [0, 1, 2, 3].map((i) => tops[Math.min(i, tops.length - 1)].x);
  const ys = [0, 1, 2, 3].map((i) => tops[Math.min(i, tops.length - 1)].y);
  const place = useAnimatedStyle(() => {
    const t = clock.get();
    const away = roam.get();
    const leg = stopAt(t);
    const left = interpolate(away, [0, 1], [x.get(), interpolate(leg, [0, 1, 2, 3], xs)]);
    const top = interpolate(away, [0, 1], [y.get(), interpolate(leg, [0, 1, 2, 3], ys)]);
    return {
      transform: [
        { translateX: left + 7 * wave(t, 9) + 3 * wave(t, 23) },
        { translateY: top + 5 * wave(t, 14, 0.2) - 26 * lift.get() },
        { rotate: `${14 + 9 * wave(t, 9, 0.25)}deg` },
      ],
    };
  });
  // A few quick beats, then a glide with the wings open.
  const wings = useAnimatedStyle(() => {
    const t = clock.get();
    const effort = Math.max(Math.min(0.5 + wave(t, 14), 1), lift.get(), 0);
    return { transform: [{ scaleX: 1 - 0.6 * effort * (0.5 - 0.5 * Math.cos(t * 2 * Math.PI * 240)) }] };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.butterfly, place]}>
      <Animated.View renderToHardwareTextureAndroid style={[styles.wings, wings]}>
        <ButterflyWings {...SIZE} />
      </Animated.View>
      <ButterflyBody {...SIZE} />
    </Animated.View>
  );
}

/** Rests at each plant in turn, there and back, over one round of the clock. */
function stopAt(t: number): number {
  'worklet';
  const legs = (t - Math.floor(t)) * 6;
  const leg = Math.floor(legs);
  const p = Math.max(0, (legs - leg) * 2 - 1);
  const along = leg + p * p * (3 - 2 * p);
  return along <= 3 ? along : 6 - along;
}

const styles = StyleSheet.create({
  butterfly: { position: 'absolute', left: -SIZE.width / 2, top: -SIZE.height, ...SIZE },
  wings: { position: 'absolute' },
});
