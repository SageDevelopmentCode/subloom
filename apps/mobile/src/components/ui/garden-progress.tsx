import { useEffect, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Aster, Cornflower, Poppy, Sprout, Sunflower } from '@/components/art/step-marks';
import { Colors } from '@/constants/theme';

const FLOWERS = [Sunflower, Aster, Poppy, Cornflower];

type GardenProgressProps = {
  step: number;
  /** How much of this step is behind them, from 0 to 1. */
  part?: number;
  /** How many there are in all. No more than five. */
  steps?: number;
};

/**
 * A path that grows as you go: a flower for each finished step and a sprout for this one. With every
 * answer the path reaches further and the sprout gets a little taller.
 */
export function GardenProgress({ step, part = 0, steps = 5 }: GardenProgressProps) {
  // Starts one step back, so arriving on a screen shows the path growing to meet you.
  const reached = useSharedValue(Math.max(step - 2, 0));
  useEffect(() => {
    const target = Math.min(step - 1 + part, steps - 1);
    reached.value = withDelay(180, withTiming(target, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [reached, step, part, steps]);
  const grown = useAnimatedStyle(() => ({ width: `${(reached.value / (steps - 1)) * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${steps}`}
      style={styles.path}>
      <View style={styles.rail} />
      <Animated.View style={[styles.rail, styles.grown, grown]} />
      {Array.from({ length: steps }, (_, i) => {
        const position = { left: `${(i / (steps - 1)) * 100}%` } as const;
        if (i + 1 > step) return <View key={i} style={[styles.dot, position]} />;
        const current = i + 1 === step;
        return (
          <View key={`${i}-${current}`} style={[styles.mark, position]}>
            <Mark
              art={current ? Sprout : FLOWERS[i]}
              size={current ? 34 : 28}
              tall={current ? 1 + part * 0.3 : 1}
              delay={current ? 480 : i + 1 === step - 1 ? 140 : null}
            />
          </View>
        );
      })}
    </View>
  );
}

type MarkProps = {
  art: ComponentType<{ width: number; height: number }>;
  size: number;
  tall: number;
  /** When it pops up, or null when it was already there. */
  delay: number | null;
};

/**
 * One plant on the path. It grows from a value of its own, not an `entering` animation: those can stop
 * halfway and stay invisible when the next question opens while they run.
 */
function Mark({ art: Art, size, tall, delay }: MarkProps) {
  const scale = useSharedValue(delay === null ? tall : 0);
  const [wait] = useState(delay);
  const arrived = useRef(delay === null);
  useEffect(() => {
    const grow = withTiming(tall, { duration: 360, easing: Easing.out(Easing.back(1.6)) });
    scale.value = withDelay(arrived.current ? 180 : (wait ?? 0), grow);
    arrived.current = true;
  }, [scale, tall, wait]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.stem, style]}>
      <Art width={size} height={size} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  path: { flex: 1, maxWidth: 208, height: 40, marginHorizontal: 14 },
  rail: {
    position: 'absolute',
    top: 28.5,
    left: 0,
    width: '100%',
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.line,
  },
  grown: { backgroundColor: Colors.leafBright },
  dot: {
    position: 'absolute',
    top: 23.5,
    width: 15,
    height: 15,
    marginLeft: -7.5,
    borderWidth: 3,
    borderColor: Colors.secondaryLine,
    borderRadius: 7.5,
    backgroundColor: Colors.cream,
  },
  // The art is taller than the path. Its lowest point sits on the line.
  mark: { position: 'absolute', bottom: 7, width: 0, alignItems: 'center', overflow: 'visible' },
  stem: { transformOrigin: 'bottom' },
});
