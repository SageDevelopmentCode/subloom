import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { DayGate } from '@/components/day/day-gate';
import { ShortPayChoice } from '@/components/day/short-pay';
import { Button, TextLink } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDays, useDaysNow } from '@/lib/days';
import { cancelDay } from '@/lib/days-api';
import { isShort, OFF_REASONS, type OffReason, type ShortPay } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { schoolPhase } from '@/lib/on-shift';
import { usePayAction } from '@/lib/pays';
import { dayInside, daysWith, daysWords, hoursWords, todayAt, type SchoolDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

/** Someone said yes, and now they are not needed. They hear why, and what it pays, in one alert. */
export default function CancelBookedDay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { schoolDays } = useDays();
  return <DayGate list={schoolDays} id={id}>{(day) => <Page key={day.id} day={day} />}</DayGate>;
}

function Page({ day }: { day: SchoolDay }) {
  const now = useDaysNow();
  // Only as it opens. Once it is cancelled this page is on its way out by itself.
  const [open] = useState(() => day.status === 'booked' && ['coming', 'missing'].includes(schoolPhase(day, now)));
  return open ? <Form day={day} now={now} /> : <Redirect href={{ pathname: '/day/[id]', params: { id: day.id } }} />;
}

function Form({ day, now }: { day: SchoolDay; now: number }) {
  const { doing, problem, run } = usePayAction();
  const { schoolDays } = useDays();
  const screen = useRef<ScreenHandle>(null);
  const [reason, setReason] = useState<OffReason | null>(null);
  const [pay, setPay] = useState<ShortPay | null>(null);
  const [asksPay, setAsksPay] = useState(false);
  const largeText = useLargeText();
  const name = firstName(day.name ?? 'your sub');
  const today = todayAt(now, day.offset);
  const short = isShort(day, now);
  // Asked for together, cancelled one at a time.
  const others = daysWith(schoolDays ?? [], day).filter(({ id }) => id !== day.id).map((one) => one.day);

  async function cancel() {
    if (!reason) return;
    if (short && !pay) {
      haptics.error();
      setAsksPay(true);
      AccessibilityInfo.announceForAccessibility(`Say if you pay ${name} for the short notice.`);
      screen.current?.scrollToEnd();
      return;
    }
    if (await run('cancel', 'cancelling a booked day', () => cancelDay(day.id, reason, short ? pay! : undefined))) router.dismissTo({ pathname: '/day/[id]', params: { id: day.id } });
  }
  const thin = (
    <SlimCallout icon="bell" end="Never counts against them" spoken={`${name} hears it right away. It never counts against them.`}>
      Told right away
    </SlimCallout>
  );
  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title="Cancel this day?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {asksPay && short && !pay && <Problem>{`Say if you pay ${name} for the short notice.`}</Problem>}
          {!largeText && thin}
          <Button kind="secondary" danger label={`Cancel ${name}'s day`} busyLabel={`Telling ${name}`} busy={doing === 'cancel'} disabled={!reason} onPress={cancel} />
          <Button label={`Keep ${name}`} disabled={!!doing} onPress={() => router.back()} />
        </>
      }>
      <Text type="lead">{`${name} is booked ${dayInside(day.day, today)}, ${hoursWords(day)}.${others.length > 0 ? ` Only this day. ${daysWords(others, today)} ${others.length > 1 ? 'stay' : 'stays'}.` : ''}`}</Text>
      <Text type="strong" accessibilityRole="header">
        Why?
      </Text>
      <ChoiceRows options={OFF_REASONS} selected={reason} onPress={setReason} />
      {reason === 'closed' && <TextLink icon="school" label="Close the whole day instead" onPress={() => router.replace({ pathname: '/day/closed', params: { day: day.day } })} />}
      {short && (
        <Animated.View entering={soft(FadeInDown.duration(200))}>
          <ShortPayChoice days={[day]} picked={pay} onPick={setPay} wrong={asksPay && !pay} />
        </Animated.View>
      )}
      {largeText && thin}
    </Screen>
  );
}
