import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVERED, COVERED_BOX, COVERED_GROUND, CoveredScene } from '@/components/art/covered-scene';
import { DayGate } from '@/components/day/day-gate';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { onBench } from '@/lib/bench';
import { useDays, useDaysNow } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { progress } from '@/lib/opening';
import { useSession } from '@/lib/session';
import { daysWith, coveredKey, daysWords, hoursWords, todayAt, type SchoolDay } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';

/** Lets the screen finish coming in first. */
const SETTLE = 380;

/** A sub said yes. It plays once, and the day comes after it. */
export default function DayCovered() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { schoolDays } = useDays();
  return (
    <DayGate list={schoolDays} id={id}>
      {(day) => (day.status === 'booked' ? <Covered day={day} all={daysWith(schoolDays ?? [], day)} /> : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />)}
    </DayGate>
  );
}

function Covered({ day, all }: { day: SchoolDay; all: SchoolDay[] }) {
  const { account } = useSession();
  const { matches } = useMatches();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const now = useDaysNow(60_000);
  const userId = account?.profile.id ?? '';
  const key = coveredKey(day);
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(key));
  const clock = useSharedValue<number>(plays && !still ? 0 : COVERED.length);
  const place = onBench(matches ?? []).findIndex((match) => match.id === day.match_id);
  const name = firstName(day.name ?? 'Your sub');
  const title = day.again ? 'Covered\u00a0again!' : all.length > 1 ? `${all.length} days are\u00a0covered!` : 'Your day is\u00a0covered!';
  const line = `${name} is coming ${lower(daysWords(all.map((one) => one.day), todayAt(now, day.offset)))}, ${hoursWords(day)}.`;

  useEffect(() => {
    if (!plays) return;
    let bell: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key }]);
      AccessibilityInfo.announceForAccessibility(title);
      if (still) return haptics.success();
      clock.set(withTiming(COVERED.length, { duration: COVERED.length, easing: Easing.linear }));
      // One buzz, as the bell rings. Skipping ahead doesn't bring it twice.
      bell = setTimeout(haptics.success, COVERED.bell[0]);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(bell);
    };
  }, [plays, still, clock, title, key, userId]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), COVERED.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  const scene = Math.min(width, MaxFormWidth * 1.2);
  return (
    <View style={styles.screen}>
      {/* A tap goes to the finished picture. The button works all along. */}
      <Pressable accessible={false} onPress={() => clock.set(COVERED.length)} style={styles.fill}>
        <ScrollView
          contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.04) }]}
          alwaysBounceVertical={false}
          showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.words, words]}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
          </Animated.View>
        </ScrollView>
        <View style={{ height: (COVERED_BOX.height * scene) / COVERED_BOX.width, alignItems: 'center' }}>
          <CoveredScene clock={clock} width={scene} place={place} still={still || !plays} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Button label="See the day" style={styles.button} onPress={() => router.replace({ pathname: '/day/[id]', params: { id: day.id } })} />
      </View>
    </View>
  );
}

/** "Today" and "Tomorrow" are in the middle of the sentence here. "Thu, Jan 28" gets an "on". */
const lower = (words: string) => (/^(Today|Tomorrow)$/.test(words) ? words.toLowerCase() : `on ${words}`);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: Colors.sky },
  top: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Gutter },
  words: { gap: 6 },
  title: { fontSize: 38, lineHeight: 45, letterSpacing: -0.6, textAlign: 'center' },
  // One color with the hill above it, without a line between them.
  footer: { marginTop: -1, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: COVERED_GROUND },
  button: { width: '100%', maxWidth: MaxFormWidth },
});
