import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { progress, type Beat } from '@/lib/opening';

export const PETAL =
  'M0 0C9.9 -10.6 18 -25 18 -33.6C18 -44.2 9 -48 0 -48C-9 -48 -18 -44.2 -18 -33.6C-18 -25 -9.9 -10.6 0 0z';
export const PINK = { back: '#E0668F', front: '#F48FB2', light: '#FBB6CD' };

type FallingPetalProps = {
  clock: SharedValue<number>;
  beat: Beat;
  order: number;
  /** How many fall together. */
  of: number;
  from: { x: number; y: number };
  /** How far they are thrown. 1 suits a whole screen. */
  spread?: number;
};

/** Thrown up a little as the flower opens, then it floats down and fades. */
export function FallingPetal({ clock, beat, order, of, from, spread = 1 }: FallingPetalProps) {
  // Spread around the flower, with no two next to each other alike.
  const angle = (order / of) * 2 * Math.PI;
  const reach = 74 + ((order * 37) % 60);
  const size = (13 + ((order * 5) % 8)) * Math.min(1, 0.5 + spread / 2);
  const [start, length] = beat;
  const wait = (order * 53) % 260;
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), [start + wait, length - wait]);
    const out = Easing.out(Easing.cubic)(Math.min(p * 1.7, 1));
    return {
      opacity: p === 0 ? 0 : Math.min(1, (1 - p) * 3.2),
      transform: [
        { translateX: spread * (Math.cos(angle) * reach * out * 1.25 + 14 * Math.sin(p * 7 + order)) },
        { translateY: spread * (Math.sin(angle) * reach * 0.7 * out - 34 * out + 190 * p * p) },
        { rotate: `${order * 40 + 210 * p}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.petal, { left: from.x - size / 2, top: from.y - size / 2 }, style]}>
      <Svg viewBox="-18 -48 36 48" width={size} height={size * 1.33}>
        <Path d={PETAL} fill={order % 3 === 0 ? PINK.back : order % 3 === 1 ? PINK.front : PINK.light} />
      </Svg>
    </Animated.View>
  );
}

const BURST = 1500;

/** A handful of petals from one spot, once, as soon as it is on the screen. None when motion is off. */
export function PetalBurst({ from, count = 8, spread = 0.5 }: { from: { x: number; y: number }; count?: number; spread?: number }) {
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    clock.set(withTiming(BURST, { duration: BURST, easing: Easing.linear }));
  }, [clock]);
  if (still) return null;
  return (
    <View pointerEvents="none" style={styles.burst} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <FallingPetal key={i} clock={clock} beat={[0, BURST]} order={i} of={count} from={from} spread={spread} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  petal: { position: 'absolute' },
  burst: { ...StyleSheet.absoluteFill, zIndex: 1 },
});
