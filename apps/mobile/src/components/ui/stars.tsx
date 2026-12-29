import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

const STAR = 'M12 2.6l2.85 5.95 6.55.85-4.8 4.55 1.2 6.5L12 17.3l-5.8 3.15 1.2-6.5L2.6 9.4l6.55-.85z';
const FIVE = [1, 2, 3, 4, 5];

function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size}>
      <Path d={STAR} fill={on ? '#FFC22E' : Colors.white} stroke={on ? '#C98A12' : Colors.secondaryLine} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

/** How many stars someone got. */
export function Stars({ count, size = 20 }: { count: number; size?: number }) {
  return (
    <View style={styles.few} accessible accessibilityLabel={`${count} of 5 stars`}>
      {FIVE.map((n) => (
        <Star key={n} on={n <= Math.round(count)} size={size} />
      ))}
    </View>
  );
}

/** Five big ones to tap. They light up from the first to the one that was tapped. */
export function PickStars({ count, onPick }: { count: number; onPick: (count: number) => void }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {FIVE.map((n) => (
        <Pressable
          key={n}
          onPressIn={haptics.select}
          onPress={() => onPick(n)}
          accessibilityRole="radio"
          accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}`}
          accessibilityState={{ checked: n === count }}
          style={styles.one}>
          <Pop on={n <= count} order={n}>
            <Star on={n <= count} size={46} />
          </Pop>
        </Pressable>
      ))}
    </View>
  );
}

function Pop({ on, order, children }: { on: boolean; order: number; children: React.ReactNode }) {
  const still = useReducedMotion();
  const size = useSharedValue(1);
  useEffect(() => {
    if (on && !still) size.set(withDelay((order - 1) * 35, withSequence(withTiming(1.22, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 240 }))));
  }, [on, order, size, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  few: { flexDirection: 'row', gap: 2 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  one: { flex: 1, maxWidth: 62, minHeight: 58, alignItems: 'center', justifyContent: 'center' },
});
