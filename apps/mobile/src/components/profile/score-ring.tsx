import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedReaction, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { levelOf } from '@/lib/profile';

const SIZE = 54;
const LINE = 5;
const AROUND = Math.PI * (SIZE - LINE);

const Arc = Animated.createAnimatedComponent(Circle);

/** The score, with green around it for how much of the 100 they have. It opens their account. */
export function ScoreRing({ score, onPress }: { score: number; onPress: () => void }) {
  const { at, shown } = useCount(score);
  const filled = useAnimatedProps(() => ({ strokeDashoffset: AROUND * (1 - at.get() / 100) }));
  const circle = { cx: SIZE / 2, cy: SIZE / 2, r: (SIZE - LINE) / 2, fill: 'none', strokeWidth: LINE };
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`My account. Your score is ${score} of 100, ${levelOf(score)}. Only you see this.`}
      style={({ pressed }) => [styles.ring, pressed && { transform: [{ scale: 0.95 }] }]}>
      <Svg width={SIZE} height={SIZE} style={styles.arc}>
        <Circle {...circle} stroke={Colors.track} />
        <Arc {...circle} stroke={Colors.leaf} strokeLinecap="round" strokeDasharray={[AROUND, AROUND]} animatedProps={filled} />
      </Svg>
      <View>
        <Text type="strong" style={styles.number} maxFontSizeMultiplier={1.1}>
          {shown}
        </Text>
      </View>
    </Pressable>
  );
}

/** Counts to a new score instead of jumping. */
function useCount(score: number): { at: SharedValue<number>; shown: number } {
  const at = useSharedValue(score);
  const [shown, setShown] = useState(score);
  useEffect(() => {
    if (at.get() !== score) at.set(withDelay(220, withTiming(score, { duration: 900, easing: Easing.out(Easing.cubic) })));
  }, [at, score]);
  useAnimatedReaction(
    () => Math.round(at.get()),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setShown, now);
    }
  );
  return { at, shown };
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: SIZE / 2, backgroundColor: Colors.white },
  // It fills from the top.
  arc: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  number: { color: Colors.leafDark, fontVariant: ['tabular-nums'] },
});
