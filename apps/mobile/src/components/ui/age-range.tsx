import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { AGE_MAX, AGE_MIN, moveAge, type Ages } from '@/lib/ages';
import { haptics } from '@/lib/haptics';

type AgeRangeProps = { value: Ages; onChange: (ages: Ages) => void };

const KNOB = 26;
const QUICK = { duration: 110 };

/** Drag either end, or step by one year with the buttons. */
export function AgeRange({ value, onChange }: AgeRangeProps) {
  const width = useSharedValue(0);
  const held = useSharedValue<keyof Ages | null>(null);
  const last = useSharedValue(0);

  function set(end: keyof Ages, age: number) {
    const next = moveAge(value, end, age);
    if (next.min === value.min && next.max === value.max) return;
    haptics.select();
    onChange(next);
  }

  // The whole track takes the drag and moves the nearer end, so nobody has to hit a small knob.
  const pan = usePanGesture({
    // Sideways only, so a scroll that begins here still scrolls the page.
    activeOffsetX: [-4, 4],
    failOffsetY: [-14, 14],
    onActivate: (e) => {
      const age = AGE_MIN + ((e.x - KNOB / 2 - e.translationX) / width.get()) * (AGE_MAX - AGE_MIN);
      const middle = (value.min + value.max) / 2;
      // When both ends sit on the same age, the direction decides.
      const end = value.min === value.max ? (e.translationX < 0 ? 'min' : 'max') : age < middle ? 'min' : 'max';
      held.set(end);
      last.set(value[end]);
    },
    onUpdate: (e) => {
      const end = held.get();
      if (!end) return;
      const next = Math.round(AGE_MIN + ((e.x - KNOB / 2) / width.get()) * (AGE_MAX - AGE_MIN));
      if (next === last.get()) return;
      last.set(next);
      scheduleOnRN(set, end, next);
    },
    onFinalize: () => {
      held.set(null);
    },
  });

  const { min, max } = value;
  // Placed by share of the track, so the ends are right from the first frame, before anything is measured.
  const share = (years: number) => {
    'worklet';
    return `${(years / (AGE_MAX - AGE_MIN)) * 100}%` as const;
  };
  // Glides during a drag. Otherwise it is placed outright, so the ends are right even if animations are off.
  const glide = (to: `${number}%`) => {
    'worklet';
    return held.get() ? withTiming(to, QUICK) : to;
  };
  const fill = useAnimatedStyle(() => ({
    left: glide(share(min - AGE_MIN)),
    width: glide(share(max - min)),
  }));
  const minKnob = useAnimatedStyle(() => ({
    left: glide(share(min - AGE_MIN)),
    transform: [{ scale: withTiming(held.get() === 'min' ? 1.2 : 1, QUICK) }],
  }));
  const maxKnob = useAnimatedStyle(() => ({
    left: glide(share(max - AGE_MIN)),
    transform: [{ scale: withTiming(held.get() === 'max' ? 1.2 : 1, QUICK) }],
  }));

  return (
    <View style={styles.card}>
      <GestureDetector gesture={pan}>
        {/* The steppers below do the same job with a screen reader. */}
        <View
          collapsable={false}
          style={styles.track}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onLayout={(e) => {
            width.set(e.nativeEvent.layout.width - KNOB);
          }}>
          <View style={styles.rail} />
          <View style={styles.lane}>
            <Animated.View style={[styles.fill, fill]} />
            <Animated.View style={[styles.knob, minKnob]} />
            <Animated.View style={[styles.knob, maxKnob]} />
          </View>
        </View>
      </GestureDetector>
      <View style={styles.steppers}>
        <Stepper label="Youngest" value={min} onStep={(by) => set('min', min + by)} />
        <Stepper label="Oldest" value={max} onStep={(by) => set('max', max + by)} />
      </View>
    </View>
  );
}

type StepperProps = { label: string; value: number; onStep: (by: 1 | -1) => void };

function Stepper({ label, value, onStep }: StepperProps) {
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${label} age`}
      accessibilityValue={{ text: `${value}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
      <Text type="small">{label}</Text>
      <View style={styles.stepRow}>
        <StepButton icon="minus" onPress={() => onStep(-1)} />
        <Text type="big" style={styles.age}>
          {value}
        </Text>
        <StepButton icon="plus" onPress={() => onStep(1)} />
      </View>
    </View>
  );
}

function StepButton({ icon, onPress }: { icon: 'minus' | 'plus'; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.step, pressed && styles.stepDown]}>
      <Icon name={icon} size={18} color={Colors.leaf} strokeWidth={2.6} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
    boxShadow: `0 3px 0 ${Colors.lineShade}`,
  },
  track: { height: 44, marginVertical: -9, justifyContent: 'center' },
  rail: { height: 8, borderRadius: 4, backgroundColor: Colors.track },
  // Runs between the middles of the two outermost knobs, so 0% and 100% are the first and last age.
  lane: { position: 'absolute', left: KNOB / 2, right: KNOB / 2, height: KNOB, justifyContent: 'center' },
  fill: { position: 'absolute', height: 8, backgroundColor: Colors.leafBright },
  knob: {
    position: 'absolute',
    marginLeft: -KNOB / 2,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    borderWidth: 6,
    borderColor: Colors.leaf,
    backgroundColor: Colors.white,
  },
  steppers: { flexDirection: 'row', gap: 26 },
  stepper: { flex: 1 },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: 22,
    backgroundColor: Colors.white,
  },
  stepDown: { backgroundColor: Colors.selected, borderColor: Colors.leaf },
  // Baloo sits high in its line, so this brings the number level with the buttons.
  age: { minWidth: 34, paddingTop: 5, textAlign: 'center' },
});
