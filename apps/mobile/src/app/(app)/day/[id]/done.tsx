import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROW, ROW_BOX, ROW_GROUND, ROW_SKY, RowScene } from '@/components/art/row-scene';
import { DayGate } from '@/components/day/day-gate';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Gutter, MaxFormWidth } from '@/constants/theme';
import { useDays } from '@/lib/days';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { doneKey, doneWords, isBig, placeInRow, spanWords } from '@/lib/on-shift';
import { progress } from '@/lib/opening';
import { useSession } from '@/lib/session';
import type { SubDay } from '@/lib/shifts';

/** Lets the screen finish coming in first. */
const SETTLE = 380;

/** They clocked out. A new flower in their row, once, and then how the school was. */
export default function ShiftDone() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays } = useDays();
  return <DayGate list={subDays} id={id}>{(day) => <Done day={day} />}</DayGate>;
}

function Done({ day }: { day: SubDay }) {
  const { account } = useSession();
  const { done, subDays, unsent } = useDays();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const userId = account?.profile.id ?? '';
  const key = doneKey(day.id);
  // Decided once, as it opens. Coming back finds the finished picture.
  const [plays] = useState(() => !seenMoments(userId).includes(key));
  const [count] = useState(() => (placeInRow(subDays ?? [], done, day.id) ?? 0) + 1);
  const clock = useSharedValue<number>(plays && !still ? 0 : ROW.length);
  const big = isBig(count);
  const { title, line } = doneWords(count, account?.profile.full_name ?? null);
  const { in_at: from, out_at: to } = day.times ?? {};
  const waiting = unsent.includes(day.id);

  useEffect(() => {
    if (!plays) return;
    let bloom: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, [{ key }]);
      AccessibilityInfo.announceForAccessibility(`${title} ${line}`);
      if (still) return haptics.success();
      clock.set(withTiming(ROW.length, { duration: ROW.length, easing: Easing.linear }));
      // One buzz, as the flower opens. Skipping ahead doesn't bring it twice.
      bloom = setTimeout(haptics.success, ROW.buzz);
    }, SETTLE);
    return () => {
      clearTimeout(timer);
      clearTimeout(bloom);
    };
  }, [plays, still, clock, title, line, key, userId]);

  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), ROW.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 20 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  const scene = Math.min(width, MaxFormWidth * 1.2);
  const toDay = () => router.replace({ pathname: '/day/[id]', params: { id: day.id } });
  return (
    <View style={styles.screen}>
      {/* A tap goes to the finished picture. The button works all along. */}
      <Pressable accessible={false} onPress={() => clock.set(ROW.length)} style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.top, { paddingTop: insets.top + Math.max(18, height * 0.04) }]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.words, words]}>
            <Text type="title" accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.center} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
            {from && to && (
              <Text type="bodyBold" color="muted" style={styles.center} maxFontSizeMultiplier={1.5}>
                {`${spanWords({ from, to }, day.offset)}${waiting ? '. We send it once you are online' : ''}`}
              </Text>
            )}
          </Animated.View>
        </ScrollView>
        <View style={{ height: (ROW_BOX.height * scene) / ROW_BOX.width, alignItems: 'center' }}>
          <RowScene clock={clock} width={scene} count={count} big={big} still={still || !plays} />
        </View>
      </Pressable>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {day.review || waiting ? (
          <Button label="See the day" style={styles.button} onPress={toDay} />
        ) : (
          <>
            <Button label="How was the school?" style={styles.button} onPress={() => router.replace({ pathname: '/day/[id]/review', params: { id: day.id } })} />
            <Button kind="secondary" label="Later" style={styles.button} onPress={toDay} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flex: 1, backgroundColor: ROW_SKY },
  top: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: Gutter },
  words: { gap: 6 },
  title: { fontSize: 38, lineHeight: 45, letterSpacing: -0.6, textAlign: 'center' },
  // One color with the hill above it, without a line between them.
  footer: { marginTop: -1, gap: 8, paddingTop: 6, paddingHorizontal: Gutter, alignItems: 'center', backgroundColor: ROW_GROUND },
  button: { width: '100%', maxWidth: MaxFormWidth },
});
