import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BACK, RESTING_BOX, RESTING_GROUND, RestingScene } from '@/components/art/resting-scene';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { progress } from '@/lib/opening';
import { backKey } from '@/lib/safety';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';

/** Lets the screen finish coming in first. */
const SETTLE = 380;

/** A pause ended well, and the flowers open again. It plays once, and home comes after it. */
export default function WelcomeBack() {
  const { account } = useSession();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const pause = account?.pause?.ended_as === 'back' ? account.pause : null;
  const userId = account?.profile.id ?? '';
  const key = pause ? backKey(pause) : '';
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(key));
  const clock = useSharedValue<number>(plays && !still ? 0 : BACK.length);
  const name = firstName(account?.profile.full_name);
  const title = name ? `Welcome back, ${name}` : 'Welcome back';
  const school = account?.profile.role === 'school';
  const line = school ? 'You can ask your bench again.' : 'Schools can ask you again.';
  // A day someone else took stays with them, so nobody comes in for a day that is not theirs.
  const days = pause && pause.off > 0 ? (school ? 'Days we took off stay off until you ask again.' : 'Your Days show what is still yours.') : null;

  useEffect(() => {
    if (!plays || !key) return;
    let bloom: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key }]);
      AccessibilityInfo.announceForAccessibility(`${title}. ${line}`);
      if (still) return haptics.success();
      clock.set(withTiming(BACK.length, { duration: BACK.length, easing: Easing.linear }));
      // One buzz, as the middle one opens.
      bloom = setTimeout(haptics.success, BACK.open[0] + 350);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(bloom);
    };
  }, [plays, still, clock, title, line, key, userId]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), BACK.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  if (!pause) return <Redirect href="/home" />;
  const scene = Math.min(width, MaxFormWidth * 1.2);
  return (
    <View style={styles.screen}>
      {/* A tap goes to the finished picture. The button works all along. */}
      <Pressable accessible={false} onPress={() => clock.set(BACK.length)} style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.04) }]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.words, words]}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
            {pause.answer && (
              <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
                {pause.answer}
              </Text>
            )}
            {days && (
              <Text type="note" style={styles.center}>
                {days}
              </Text>
            )}
          </Animated.View>
        </ScrollView>
        <View style={{ height: (RESTING_BOX.height * scene) / RESTING_BOX.width, alignItems: 'center' }}>
          <RestingScene clock={clock} width={scene} petals={plays && !still} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Button
          label={school ? 'Go to my bench' : 'Go to my days'}
          style={styles.button}
          onPress={() => {
            markMomentsSeen(userId, [{ key }]);
            router.dismissTo(school ? '/home' : '/days');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: Colors.sky },
  top: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Gutter },
  words: { gap: 6 },
  title: { fontSize: 38, lineHeight: 45, letterSpacing: -0.6, textAlign: 'center' },
  // One color with the hill above it, without a line between them.
  footer: { marginTop: -1, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: RESTING_GROUND },
  button: { width: '100%', maxWidth: MaxFormWidth },
});
