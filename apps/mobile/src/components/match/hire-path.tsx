import { useEffect, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { PetalBurst } from '@/components/art/petals';
import { Aster, Cornflower, Poppy, Sprout, Sunflower } from '@/components/art/step-marks';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { STEPS } from '@/lib/steps';

const FLOWERS: ComponentType<{ width: number; height: number }>[] = [Sunflower, Aster, Poppy, Cornflower];
const HEAD = 38;

type HirePathProps = {
  /** The four from the invite on, unless a screen is about a later part. */
  steps?: readonly string[];
  /** How many steps are finished. */
  done: number;
  /** The last finished step has only just been, so its flower opens now. */
  opening?: boolean;
  /** Said aloud in place of what is done and next. */
  label?: string;
};

/** From the invite to the bench: a flower for each finished step and a sprout for the next. */
export function HirePath({ steps = STEPS, done, opening = false, label }: HirePathProps) {
  const next = steps[done];
  // From the middle of the first step to the middle of the last.
  const ends = { left: `${50 / steps.length}%`, width: `${100 - 100 / steps.length}%` } as const;
  return (
    <View
      style={styles.path}
      accessible
      accessibilityLabel={label ?? `${steps.slice(0, done).map((step) => `${step} done`).join(', ') || 'Nothing done yet'}. ${next ? `Next: ${next}` : ''}`}>
      <View style={[styles.rail, ends]} />
      <View style={[styles.rail, ends, styles.grown, { width: `${(Math.min(done, steps.length - 1) / steps.length) * 100}%` }]} />
      {steps.map((step, i) => (
        <View key={step} style={styles.step}>
          <View style={styles.mark}>
            {i < done ? (
              <Opened art={FLOWERS[i]} move={opening && i === done - 1} />
            ) : i === done ? (
              <Sprout width={HEAD} height={HEAD} />
            ) : (
              <View style={styles.dot} />
            )}
          </View>
          <Text type="smallHeavy" color={i <= done ? 'ink' : 'muted'} maxFontSizeMultiplier={1.15} numberOfLines={1}>
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}

type SmallPathProps = Pick<HirePathProps, 'done' | 'opening'> & { /** How many steps there are. */ of?: number; size?: number };

/** The same path with no words, small enough to sit beside a name. Whatever holds it says how far they are. */
export function SmallPath({ done, of = STEPS.length, opening = false, size = 20 }: SmallPathProps) {
  return (
    <View style={styles.small} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {FLOWERS.slice(0, of).map((art, i) => (
        <View key={i} style={[styles.mark, { width: size, height: size }]}>
          {i < done ? <Opened art={art} move={opening && i === done - 1} size={size} /> : i === done ? <Sprout width={size} height={size} /> : <View style={styles.speck} />}
        </View>
      ))}
    </View>
  );
}

type OpenedProps = { art: ComponentType<{ width: number; height: number }>; move: boolean; /** Off where many open at once. */ petals?: boolean; size?: number };

/** A flower that turns as it opens, with a few petals. Without `move` it is simply there. */
export function Opened({ art: Art, move, petals = true, size = HEAD }: OpenedProps) {
  const still = useReducedMotion();
  const open = useSharedValue(move && !still ? 0 : 1);
  useEffect(() => {
    if (move) open.set(withDelay(160, withTiming(1, { duration: 620, easing: Easing.out(Easing.back(2)) })));
  }, [move, open]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${-80 * (1 - open.get())}deg` }, { scale: open.get() }] }));
  return (
    <>
      {move && petals && <PetalBurst count={7} spread={0.4} from={{ x: size / 2, y: size / 2 }} />}
      <Animated.View style={style}>
        <Art width={size} height={size} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  path: { flexDirection: 'row', paddingVertical: 4 },
  rail: {
    position: 'absolute',
    top: 4 + HEAD / 2 - 2,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.line,
  },
  grown: { backgroundColor: Colors.leafSoft },
  step: { flex: 1, alignItems: 'center', gap: 5 },
  mark: { width: HEAD, height: HEAD, alignItems: 'center', justifyContent: 'center' },
  small: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  speck: { width: 9, height: 9, borderWidth: 2, borderColor: Colors.secondaryLine, borderRadius: 5, backgroundColor: Colors.white },
  dot: { width: 16, height: 16, borderWidth: 3, borderColor: Colors.secondaryLine, borderRadius: 8, backgroundColor: Colors.white },
});
