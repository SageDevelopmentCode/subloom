import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Bud } from '@/components/art/bud';
import { DayGate } from '@/components/day/day-gate';
import { Facts, type Fact } from '@/components/day/facts';
import { TimeLeft } from '@/components/day/time-left';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { takeTapped } from '@/lib/alerts';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { answerAsk } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { askTimes, askTitle, canAnswer, dateWords, dayWords, hoursWords, milesWords, openDays, payWords, sumWords, todayAt, whyWords, type Ask } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { useLargeText } from '@/lib/use-large-text';

/** A school asks for a day. Everything to decide on, and two buttons. */
export default function Request() {
  const { id, tap } = useLocalSearchParams<{ id: string; tap?: string }>();
  const { asks } = useDays();
  return (
    <DayGate list={asks} id={id}>
      {(ask) => <OneAsk key={id} ask={ask} tap={tap} />}
    </DayGate>
  );
}

function OneAsk({ ask, tap }: { ask: Ask; tap?: string }) {
  const now = useDaysNow();
  const largeText = useLargeText();
  const { doing, problem, run } = useDayAction();
  const [passed, setPassed] = useState(false);
  const today = todayAt(now, ask.offset);
  const days = openDays(ask);
  const open = canAnswer(ask);
  const several = ask.days.length > 1;

  async function answer(yes: boolean) {
    let result: string | null = null;
    const first = days[0]?.id;
    const worked = await run(yes ? 'yes' : 'pass', yes ? 'saying yes to a day' : 'passing on a day', async () => {
      result = await answerAsk(ask.id, yes);
    });
    if (!worked) return;
    if (result === 'yes' && first) return router.replace({ pathname: '/day/[id]', params: { id: first } });
    if (result === 'passed') {
      setPassed(true);
      haptics.select();
      AccessibilityInfo.announceForAccessibility('No problem. We ask someone else.');
    }
  }

  // They already answered with a button on the alert. This finishes it.
  const finish = useEffectEvent(() => {
    const yes = takeTapped(ask.id);
    if (yes !== null && canAnswer(ask)) void answer(yes);
  });
  useEffect(() => {
    const timer = setTimeout(finish);
    return () => clearTimeout(timer);
  }, [tap]);

  if (passed || (ask.status === 'passed' && open)) {
    return (
      <Screen gap={14} header={<PlainHeader title="No problem" back="/days" />} footer={<Button label="Done" onPress={() => router.dismissTo('/days')} />}>
        <Animated.View entering={soft(FadeIn.duration(260))} style={styles.passed}>
          <Bud tip="#F48FB2" shade="#E0668F" width={62} height={75} />
          <Text type="lead" style={styles.center}>
            We ask someone else. Passing never counts against you.
          </Text>
          {problem && <Problem>{problem}</Problem>}
          {open && <TextLink label="I can do it after all" busyLabel="One moment" busy={doing === 'yes'} onPress={() => void answer(true)} />}
        </Animated.View>
      </Screen>
    );
  }
  if (!open) {
    const { title, line } = whyWords(ask);
    const times = askTimes(ask, now);
    const mine = ask.status === 'yes' && ask.days[0];
    return (
      <Screen
        gap={14}
        header={<PlainHeader title={title} back="/days" />}
        footer={<Button label={mine ? 'See the day' : 'Done'} onPress={() => (mine ? router.replace({ pathname: '/day/[id]', params: { id: mine.id } }) : router.dismissTo('/days'))} />}>
        <Animated.View entering={soft(FadeIn.duration(260))} style={styles.passed} accessibilityLiveRegion="polite">
          <Bud tip="#C9A5EA" shade="#A47CD0" width={62} height={75} />
          <Text type="lead" style={styles.center}>
            {line}
          </Text>
          <Text type="note" style={styles.center}>
            {[ask.school, ...ask.days.map(({ day }) => dateWords(day))].join(' · ')}
          </Text>
        </Animated.View>
        {times.length > 0 && <Facts facts={times} />}
      </Screen>
    );
  }

  const facts: Fact[] = [
    several
      ? { icon: 'calendar', tint: 0, title: `${days.length} days`, line: days.map((one) => `${dayWords(one.day, today)}, ${hoursWords(one)}`).join('\n') }
      : { icon: 'clock', tint: 0, title: hoursWords(days[0]), line: dayWords(days[0].day, today) },
    { icon: 'heart', tint: 4, title: payWords(ask.rate, days), line: sumWords(ask.rate, days) },
    ...(ask.miles !== null ? [{ icon: 'pin', tint: 2, title: milesWords(ask.miles)!, line: ask.city } as const] : []),
  ];
  const ages = ask.age_min === null ? null : ask.age_min === ask.age_max ? `Age ${ask.age_min}` : `Ages ${ask.age_min} to ${ask.age_max}`;
  const late = ask.status === 'no_answer';
  const everyone = ask.pace === 'all';
  const who = (
    <SlimCallout
      icon="leaf"
      end={late ? 'Still open' : everyone ? 'First yes gets it' : 'Passing is fine'}
      spoken={late ? 'The time ran out, but this day is still open.' : everyone ? 'Everyone is asked. The first yes gets it.' : 'Only you are asked now. Passing is fine.'}>
      {late ? 'Time ran out' : everyone ? 'Everyone is asked' : 'Only you are asked now'}
    </SlimCallout>
  );
  return (
    <Screen
      gap={13}
      header={<PlainHeader title={askTitle(ask, now)} back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {!largeText && who}
          <View style={styles.two}>
            <Button kind="secondary" label="Pass" style={styles.pass} busy={doing === 'pass'} disabled={doing === 'yes'} onPress={() => void answer(false)} />
            <Button label="Accept" style={styles.accept} busy={doing === 'yes'} busyLabel="One moment" disabled={doing === 'pass'} onPress={() => void answer(true)} />
          </View>
        </>
      }>
      {/* With large text the buttons need the room at the bottom. */}
      {largeText && who}
      <View style={styles.top}>
        <View style={styles.school} accessible>
          <Text type="big">{ask.school}</Text>
          {ages && (
            <Text type="lead" color="muted">
              {ages}
            </Text>
          )}
        </View>
        {!late && <TimeLeft until={ask.answer_by} now={now} />}
      </View>
      <Facts facts={facts} />
      {ask.steps.length > 0 && (
        <Card style={styles.steps}>
          <Text type="strong" accessibilityRole="header">
            The day
          </Text>
          <View style={styles.chips} accessible accessibilityLabel={ask.steps.join(', ')}>
            {ask.steps.map((step, i) => (
              <View key={i} style={styles.chip}>
                <Text type="label" color="doneInk" maxFontSizeMultiplier={1.5}>
                  {step}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  // The time goes under a long name instead of squeezing it.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  school: { flexGrow: 1, flexShrink: 1 },
  passed: { alignItems: 'center', gap: 14, paddingTop: 36 },
  two: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  pass: { flex: 1, minHeight: 54 },
  accept: { flex: 2 },
  steps: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: Colors.mint },
});
