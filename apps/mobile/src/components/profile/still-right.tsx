import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { WATER_LENGTH, WeekWater } from '@/components/profile/week-water';
import { FreeWeek } from '@/components/sub-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Sub } from '@/lib/account';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { shortDay } from '@/lib/month';
import { report } from '@/lib/report';
import { weekIsFresh } from '@/lib/schools';
import { confirmWeek } from '@/lib/schools-api';
import { useSession } from '@/lib/session';
import { soft } from '@/lib/soft';
import { useLargeText } from '@/lib/use-large-text';
import { useNow } from '@/lib/use-now';
import { weekWords, type Week } from '@/lib/week';

/** Says that the week is right. The water plays once the server has it, and the page reads it again when it has passed. */
function useStillRight() {
  const { refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Goes up by one for each time the can passes. */
  const [watered, setWatered] = useState(0);
  const [pouring, setPouring] = useState(false);
  /** The server has it, also while the page still shows what it was. */
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await confirmWeek();
    } catch (error) {
      report(error, 'confirming their week');
      haptics.error();
      setBusy(false);
      return setProblem(explainBriefly(error));
    }
    haptics.success();
    AccessibilityInfo.announceForAccessibility('Thank you. You show up higher in search for the next 2 weeks.');
    setWatered((times) => times + 1);
    setPouring(true);
    setSaved(true);
    timer.current = setTimeout(() => {
      setPouring(false);
      // It is saved, so not being able to read it again is not their problem.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      refresh().catch(() => {}).finally(() => setBusy(false));
    }, WATER_LENGTH);
  }

  return { busy, problem, watered, pouring, saved, confirm };
}

/** Under their free times: when they last said it is right, or a button to say so. */
export function StillRight({ sub, children }: { sub: Sub; children: (watered: number) => ReactNode }) {
  const now = useNow();
  const [width, setWidth] = useState(0);
  const { busy, problem, watered, pouring, saved, confirm } = useStillRight();
  const fresh = weekIsFresh(sub, now) || saved;
  return (
    <View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={pouring && styles.over}>
        {children(watered)}
        {pouring && <WeekWater width={width} />}
      </View>
      <View style={styles.under}>
        {problem && <Problem>{problem}</Problem>}
        {fresh ? (
          <Animated.View entering={soft(FadeIn.duration(220))} style={styles.fresh} accessible>
            <Icon name="check" size={18} strokeWidth={3.2} color={Colors.leaf} />
            <Text type="note" style={styles.fill}>
              {`Right as of ${shortDay(saved ? new Date(now) : new Date(sub.week_confirmed_at))}. You show up higher.`}
            </Text>
          </Animated.View>
        ) : (
          <>
            <Text type="note">Say it every 2 weeks to show up higher.</Text>
            <Button label="Still right" busyLabel="Saving" busy={busy} onPress={confirm} />
          </>
        )}
      </View>
    </View>
  );
}

/** For the top of the profile, once it has been 2 weeks. It goes away with one tap. */
export function WeekQuestion({ sub }: { sub: Sub }) {
  const largeText = useLargeText();
  const [width, setWidth] = useState(0);
  const { busy, problem, watered, pouring, saved, confirm } = useStillRight();
  const week = { mornings: sub.free_mornings, afternoons: sub.free_afternoons } as Week;
  return (
    <Animated.View layout={LinearTransition.duration(220)} exiting={FadeOut.duration(200)}>
      <Card style={styles.question}>
        <View style={styles.words}>
          <Text type="strong">Is your week still right?</Text>
          <Text type="body" color="muted">
            You show up higher when you say so every 2 weeks.
          </Text>
        </View>
        {largeText ? (
          <Text type="bodyBold">{weekWords(week)}</Text>
        ) : (
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={pouring && styles.over}>
            <FreeWeek week={week} reveal={false} plain watered={watered} />
            {pouring && <WeekWater width={width} />}
          </View>
        )}
        {problem && <Problem>{problem}</Problem>}
        <View style={[styles.answers, largeText && styles.stacked]}>
          <Button kind="secondary" label="Change it" disabled={busy} style={!largeText && styles.change} onPress={() => router.push('/profile/free')} />
          <Button label="Still right" busyLabel="Saving" busy={busy} done={saved ? 'Thank you' : null} style={!largeText && styles.right} onPress={confirm} />
        </View>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The can comes in from above.
  over: { zIndex: 2 },
  under: { gap: 9, paddingHorizontal: 10, paddingBottom: 10 },
  fresh: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  question: { gap: 13, zIndex: 1 },
  words: { gap: 1 },
  answers: { flexDirection: 'row', gap: 10 },
  stacked: { flexDirection: 'column' },
  change: { flex: 1, minHeight: 54 },
  right: { flex: 1.3 },
});
