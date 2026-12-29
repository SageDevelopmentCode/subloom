import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { YES, YES_BOX, YES_GROUND, YesScene } from '@/components/art/yes-scene';
import { MatchGate } from '@/components/match/match-gate';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { Match, SchoolView } from '@/lib/match';
import { yesKey } from '@/lib/match-moments';
import { useMatches } from '@/lib/matches';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { progress } from '@/lib/opening';
import { useSession } from '@/lib/session';

/** Lets the screen finish sliding in first. */
const SETTLE = 420;

/** A school said yes to a sub that asked. It plays once, and the chat comes after it. */
export default function SaidYes() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <MatchGate id={id}>
      {(match) => (match.asked && match.school && match.status === 'talking' ? <Yes match={match} school={match.school} /> : <Redirect href={{ pathname: '/chat/[id]', params: { id } }} />)}
    </MatchGate>
  );
}

function Yes({ match, school }: { match: Match; school: SchoolView }) {
  const { account } = useSession();
  const { see } = useMatches();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const userId = account?.profile.id ?? '';
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(yesKey(match.id)));
  const clock = useSharedValue<number>(plays && !still ? 0 : YES.length);
  // Held together, so "yes!" never ends up alone on a line.
  const title = `${school.name} said\u00a0yes!`;

  useFocusEffect(
    useCallback(() => {
      see(match);
    }, [match, see])
  );
  useEffect(() => {
    if (!plays) return;
    let bell: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key: yesKey(match.id) }]);
      AccessibilityInfo.announceForAccessibility(title);
      if (still) return haptics.success();
      clock.set(withTiming(YES.length, { duration: YES.length, easing: Easing.linear }));
      // One buzz, as the bell rings. Skipping ahead doesn't bring it twice.
      bell = setTimeout(haptics.success, YES.bell[0]);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(bell);
    };
  }, [plays, still, clock, title, match.id, userId]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), YES.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  const scene = Math.min(width, MaxFormWidth * 1.2);
  const tall = (YES_BOX.height * scene) / YES_BOX.width;
  return (
    <View style={styles.screen}>
      {/* A tap goes to the finished picture. The button works all along. */}
      <Pressable accessible={false} onPress={() => clock.set(YES.length)} style={styles.fill}>
        <ScrollView
          contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.05) }]}
          alwaysBounceVertical={false}
          showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.words, words]}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.4}>
              Next is a short talk by video. They offer times, and you pick one.
            </Text>
          </Animated.View>
        </ScrollView>
        <View style={{ height: tall, alignItems: 'center' }}>
          <YesScene clock={clock} width={scene} still={still || !plays} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Button label="Open the chat" style={styles.button} onPress={() => router.dismissTo({ pathname: '/chat/[id]', params: { id: match.id } })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: Colors.sky },
  top: { flexGrow: 1, paddingHorizontal: Gutter },
  words: { gap: 6 },
  title: { fontSize: 36, lineHeight: 43, letterSpacing: -0.6, textAlign: 'center' },
  // One color with the hill above it, without a line between them.
  footer: { marginTop: -1, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: YES_GROUND },
  button: { width: '100%', maxWidth: MaxFormWidth },
});
