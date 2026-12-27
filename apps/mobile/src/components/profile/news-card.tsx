import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';

import { Bee, BeeWings } from '@/components/art/bee';
import { PetalBurst } from '@/components/art/petals';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type NewsCardProps = {
  /** A bee for someone who vouched, a badge for the team's check. */
  mark: 'bee' | 'check';
  title: string;
  line: string;
  /** Only the biggest news moves. The rest is simply there. */
  moving: boolean;
  onPress: () => void;
};

/** Good news since they last looked, at the top where it can't be missed. */
export function NewsCard({ mark, title, line, moving, onPress }: NewsCardProps) {
  const still = useReducedMotion();
  const [move] = useState(moving && !still);
  return (
    <View style={styles.top}>
      <Pressable
        onPressIn={haptics.press}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        style={({ pressed }) => pressed && { transform: [{ translateY: 2 }] }}>
        <Card style={styles.card}>
          <View style={styles.spot}>{mark === 'check' ? <CheckMark move={move} /> : <LandingBee move={move} />}</View>
          <View style={styles.words}>
            <Text type="strong">{title}</Text>
            <Text type="body">{line}</Text>
          </View>
          <Icon name="forward" size={18} color={Colors.leaf} />
        </Card>
      </Pressable>
      {move && mark === 'check' && <PetalBurst count={7} spread={0.42} from={{ x: 42, y: 34 }} />}
    </View>
  );
}

function CheckMark({ move }: { move: boolean }) {
  const size = useSharedValue(move ? 0 : 1);
  useEffect(() => {
    size.set(withTiming(1, { duration: 420, easing: Easing.out(Easing.back(2.2)) }));
  }, [size]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  return (
    <Animated.View style={[styles.check, style]}>
      <Icon name="check" size={26} strokeWidth={3.4} color={Colors.white} />
    </Animated.View>
  );
}

const FLIGHT = 1250;

/** Comes in from the right with a dip, settles, and folds its wings. */
function LandingBee({ move }: { move: boolean }) {
  const flown = useSharedValue(move ? 0 : 1);
  const beat = useSharedValue(0);
  useEffect(() => {
    if (!move) return;
    flown.set(withTiming(1, { duration: FLIGHT, easing: Easing.out(Easing.quad) }));
    beat.set(withRepeat(withSequence(withTiming(1, { duration: 55 }), withTiming(0, { duration: 55 })), -1));
    const landed = setTimeout(() => {
      cancelAnimation(beat);
      beat.set(withDelay(0, withTiming(0, { duration: 160 })));
    }, FLIGHT + 120);
    return () => clearTimeout(landed);
  }, [move, flown, beat]);
  // It faces the way it flies, so the picture is turned around.
  const body = useAnimatedStyle(() => {
    const left = 1 - flown.get();
    return {
      transform: [
        { translateX: 290 * left },
        { translateY: -46 * Math.sin(left * Math.PI * 1.5) * Math.min(1, left * 3) },
        { rotate: `${-14 * Math.sin(left * Math.PI * 1.5)}deg` },
        { scaleX: -1 },
      ],
    };
  });
  const wings = useAnimatedStyle(() => ({ transform: [{ scaleY: 1 - 0.55 * beat.get() }] }));
  return (
    <Animated.View style={[styles.bee, body]}>
      <Animated.View style={[styles.wings, wings]}>
        <BeeWings width={30} height={21} />
      </Animated.View>
      <Bee width={48} height={36} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The bee and the petals pass over the card below.
  top: { zIndex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, borderColor: Colors.mintEdge, backgroundColor: Colors.mint, boxShadow: `0 3px 0 ${Colors.mintEdge}` },
  spot: { width: 50, height: 48, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  words: { flex: 1, gap: 1 },
  check: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: Colors.leaf },
  bee: { width: 48, height: 48, justifyContent: 'flex-end' },
  wings: { position: 'absolute', left: 6, top: 2, transformOrigin: 'bottom' },
});
