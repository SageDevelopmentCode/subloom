import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buzzAt, fruitBeats, PAID, PAID_BOX, PAID_GROUND, PAID_SKY, PaidScene } from '@/components/art/basket-scene';
import { Text } from '@/components/ui/text';
import { Fonts, Gutter, MaxFormWidth } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { progress } from '@/lib/opening';
import { useSession } from '@/lib/session';

/** Lets the screen finish coming in first. */
const SETTLE = 380;

type PaidMomentProps = {
  /** Remembered on this phone, so it plays once. */
  moment: string;
  title: string;
  amount: string;
  line: string;
  /** Days in this payment, and paid before it this month. */
  days: number;
  before: number;
  visitor: 'bee' | 'butterfly';
  places: readonly number[];
  /** The buttons. They work all along. */
  children: ReactNode;
};

/** The two happy moments of pay: "All paid up!" and "You got paid!". A tap goes to the finished picture. */
export function PaidMoment({ moment, title, amount, line, days, before, visitor, places, children }: PaidMomentProps) {
  const { account } = useSession();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const userId = account?.profile.id ?? '';
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(moment));
  const [{ fruit, beats }] = useState(() => fruitBeats(days, before));
  const clock = useSharedValue<number>(plays && !still ? 0 : PAID.length);
  const buzz = buzzAt(beats);

  useEffect(() => {
    if (!plays) return;
    let landed: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key: moment }]);
      AccessibilityInfo.announceForAccessibility(`${title} ${amount}. ${line}`);
      if (still) return haptics.success();
      clock.set(withTiming(PAID.length, { duration: PAID.length, easing: Easing.linear }));
      // One buzz, as the last fruit lands. Skipping ahead doesn't bring it twice.
      landed = setTimeout(haptics.success, buzz);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(landed);
    };
  }, [plays, still, clock, title, amount, line, moment, userId, buzz]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), PAID.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });
  const grows = useAnimatedStyle(() => {
    const p = progress(clock.get(), PAID.amount);
    return { opacity: Math.min(p * 2, 1), transform: [{ scale: 0.6 + 0.4 * Easing.out(Easing.back(1.8))(p) }] };
  });

  const scene = Math.min(width, MaxFormWidth * 1.2);
  return (
    <View style={styles.screen}>
      <Pressable accessible={false} onPress={() => clock.set(PAID.length)} style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.04) }]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
          <Animated.View style={words}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
          </Animated.View>
          <Animated.View style={grows}>
            <Text style={styles.amount} maxFontSizeMultiplier={1.25} numberOfLines={1} adjustsFontSizeToFit>
              {amount}
            </Text>
          </Animated.View>
          <Animated.View style={words}>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
          </Animated.View>
        </ScrollView>
        <View style={{ height: (PAID_BOX.height * scene) / PAID_BOX.width, alignItems: 'center' }}>
          <PaidScene clock={clock} width={scene} fruit={fruit} beats={beats} visitor={visitor} places={places} still={still || !plays} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: PAID_SKY },
  top: { flexGrow: 1, justifyContent: 'center', gap: 4, paddingHorizontal: Gutter },
  title: { fontSize: 38, lineHeight: 45, letterSpacing: -0.6, textAlign: 'center' },
  amount: { fontFamily: Fonts.display, fontSize: 52, lineHeight: 62, letterSpacing: -1, textAlign: 'center' },
  // One color with the hill above it, without a line between them.
  footer: { marginTop: -1, gap: 8, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: PAID_GROUND },
});
