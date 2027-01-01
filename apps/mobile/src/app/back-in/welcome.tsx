import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GATE, GATE_BOX, GATE_GROUND, GATE_SKY, GateScene } from '@/components/art/gate-scene';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Gutter, MaxFormWidth } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { land } from '@/lib/land';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { landing } from '@/lib/next-route';
import { progress } from '@/lib/opening';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';

/** Lets the screen finish coming in first. */
const SETTLE = 420;

/** They are back in. The gate opens, and their own flowers still stand there. It plays once. */
export default function BackInWelcome() {
  const { request = '', bench = '0' } = useLocalSearchParams<{ request: string; bench: string }>();
  const { account, isLoading } = useSession();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const userId = account?.profile.id ?? '';
  const key = `back-in:${request}`;
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(key));
  const clock = useSharedValue<number>(plays && !still ? 0 : GATE.length);
  const name = firstName(account?.profile.full_name);
  const title = name ? `Welcome back, ${name}` : 'Welcome back';
  const line = 'Everything is where you left it.';

  useEffect(() => {
    if (!plays || !userId) return;
    let opened: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key }]);
      AccessibilityInfo.announceForAccessibility(`${title}. ${line}`);
      if (still) return haptics.success();
      haptics.press();
      clock.set(withTiming(GATE.length, { duration: GATE.length, easing: Easing.linear }));
      // One buzz, as the flower in the gate opens.
      opened = setTimeout(haptics.success, GATE.flowers[0] + 380);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(opened);
    };
  }, [plays, still, clock, title, key, userId]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), GATE.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  if (!account) return isLoading ? <View style={styles.screen} /> : <Redirect href="/sign-in" />;
  const scene = Math.min(width, MaxFormWidth * 1.2);
  return (
    <View style={styles.screen}>
      {/* A tap goes to the finished picture. The button works all along. */}
      <Pressable accessible={false} onPress={() => clock.set(GATE.length)} style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.04) }]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.words, words]}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
          </Animated.View>
        </ScrollView>
        <View style={{ height: (GATE_BOX.height * scene) / GATE_BOX.width, alignItems: 'center' }}>
          <GateScene clock={clock} width={scene} count={Number(bench) || 0} still={still || !plays} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Button label="Go in" onPress={() => land(landing(account))} style={styles.button} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: GATE_SKY },
  top: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Gutter },
  words: { gap: 6 },
  title: { fontSize: 36, lineHeight: 43, letterSpacing: -0.6, textAlign: 'center' },
  center: { textAlign: 'center' },
  // One color with the ground above it, without a line between them.
  footer: { marginTop: -1, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: GATE_GROUND },
  button: { width: '100%', maxWidth: MaxFormWidth },
});
