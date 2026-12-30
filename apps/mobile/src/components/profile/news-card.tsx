import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';

import { Bee, BeeWings } from '@/components/art/bee';
import { PetalBurst } from '@/components/art/petals';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { News } from '@/lib/moments';
import { useLargeText } from '@/lib/use-large-text';

type NewsCardProps = {
  news: readonly News[];
  /** The key of the biggest news. Only that one moves, and the rest is simply there. */
  moving: string | null;
};

/** Good news since they last looked, at the top where it can't be missed. It stays one card, however much there is. */
export function NewsCard({ news, moving }: NewsCardProps) {
  return (
    <Card style={styles.card}>
      {news.map((one, i) => (
        <Fragment key={one.key}>
          {i > 0 && <View style={styles.line} />}
          <NewsRow news={one} moving={one.key === moving} />
        </Fragment>
      ))}
    </Card>
  );
}

function NewsRow({ news: { kind, title, line, href }, moving }: { news: News; moving: boolean }) {
  const largeText = useLargeText();
  const still = useReducedMotion();
  const [move] = useState(moving && !still);
  // A yes gets its petals when the bee sets it down.
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (!move || kind !== 'yes') return;
    const timer = setTimeout(() => setLanded(true), FLIGHT - 200);
    return () => clearTimeout(timer);
  }, [move, kind]);
  return (
    <View style={move && styles.over}>
      <Pressable
        onPressIn={haptics.press}
        onPress={() => router.push(href)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.spot}>{kind === 'checked' ? <CheckMark move={move} /> : kind === 'nobody' ? <Calm icon={href.startsWith('/pay') ? 'cash' : 'calendar'} /> : <LandingBee move={move} />}</View>
        <View style={styles.words}>
          <Text type="strong">{title}</Text>
          <Text type="body" numberOfLines={largeText ? undefined : 2}>
            {line}
          </Text>
        </View>
        <Icon name="forward" size={18} color={Colors.leaf} />
      </Pressable>
      {((move && kind === 'checked') || landed) && <PetalBurst count={7} spread={0.42} from={{ x: 35, y: 34 }} />}
    </View>
  );
}

/** Not good news, so nothing flies in with it. */
function Calm({ icon }: { icon: IconName }) {
  return (
    <View style={[styles.check, styles.calm]}>
      <Icon name={icon} size={24} color={Colors.waitInk} />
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
  card: { paddingVertical: 5, paddingHorizontal: 6, borderColor: Colors.mintEdge, backgroundColor: Colors.mint, boxShadow: `0 3px 0 ${Colors.mintEdge}`, zIndex: 1 },
  // The bee and the petals pass over the row below.
  over: { zIndex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 18 },
  pressed: { backgroundColor: Colors.done },
  line: { height: 1.5, marginHorizontal: 10, backgroundColor: Colors.mintEdge },
  spot: { width: 50, height: 48, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  words: { flex: 1, gap: 1 },
  check: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: Colors.leaf },
  calm: { backgroundColor: Colors.sun },
  bee: { width: 48, height: 48, justifyContent: 'flex-end' },
  wings: { position: 'absolute', left: 6, top: 2, transformOrigin: 'bottom' },
});
