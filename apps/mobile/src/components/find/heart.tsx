import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { PetalBurst, PINK } from '@/components/art/petals';
import { ICON_PATHS } from '@/components/ui/icon-paths';
import { Colors } from '@/constants/theme';
import { firstName } from '@/lib/sub-options';

type HeartProps = { on: boolean; name: string; onPress: () => void };

const SIZE = 44;

/** Saves a sub for later. It pops and lets go of a petal or two, but only when it was just tapped. */
export function Heart({ on, name, onPress }: HeartProps) {
  const still = useReducedMotion();
  const size = useSharedValue(1);
  const [petals, setPetals] = useState(0);

  function press() {
    // The heart fills before the server answers, so it moves right away too.
    if (!on && !still) {
      size.set(withSequence(withTiming(0.7, { duration: 90 }), withTiming(1, { duration: 340, easing: Easing.out(Easing.back(3)) })));
      setPetals((n) => n + 1);
    }
    onPress();
  }

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  return (
    <Pressable
      onPress={press}
      accessibilityRole="togglebutton"
      accessibilityLabel={`Save ${firstName(name)}`}
      accessibilityState={{ checked: on }}
      style={styles.heart}>
      {petals > 0 && <PetalBurst key={petals} count={3} spread={0.24} from={{ x: SIZE / 2, y: SIZE / 2 }} />}
      <Animated.View style={pop}>
        <Svg width={26} height={26} viewBox="0 0 24 24" strokeWidth={2.2} strokeLinejoin="round" stroke={on ? PINK.back : Colors.field} fill={on ? PINK.front : 'none'}>
          <Path d={ICON_PATHS.heart} />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heart: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
});
