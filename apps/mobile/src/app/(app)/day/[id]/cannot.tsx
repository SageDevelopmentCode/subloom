import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DayGate } from '@/components/day/day-gate';
import { Button } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { backOut } from '@/lib/days-api';
import { REASONS, subPhase, type Reason } from '@/lib/on-shift';
import { type SubDay } from '@/lib/shifts';
import { useLargeText } from '@/lib/use-large-text';

const DAY = 24 * 60 * 60 * 1000;

/** They can't come after all. The school hears it at once, and the next one is asked. */
export default function CannotMakeIt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays } = useDays();
  const now = useDaysNow();
  return (
    <DayGate list={subDays} id={id}>
      {(day) => (['before', 'soon'].includes(subPhase(day, now)) ? <Form day={day} now={now} /> : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />)}
    </DayGate>
  );
}

function Form({ day, now }: { day: SubDay; now: number }) {
  const { doing, problem, run } = useDayAction();
  const [reason, setReason] = useState<Reason | null>(null);
  const largeText = useLargeText();
  const short = Date.parse(day.starts_at) - now < DAY;
  async function cancel() {
    if (!reason) return;
    // Away first: once it is saved the day is not theirs any more.
    if (await run('out', 'saying they can not make it', () => backOut(day.id, reason))) router.dismissTo('/days');
  }
  const [note, end] = short ? ['Less than a day before', 'It can count'] : ['More than a day before', 'It never counts'];
  const thin = (
    <SlimCallout icon="clock" end={end} spoken={`${note}. ${end}.`}>
      {note}
    </SlimCallout>
  );
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="Can't make it?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {!largeText && thin}
          <Button kind="secondary" danger label="Cancel my shift" busyLabel="Telling them" busy={doing === 'out'} disabled={!reason} onPress={cancel} />
          <Button label="Keep my shift" disabled={!!doing} onPress={() => router.back()} />
        </>
      }>
      <Text type="lead">{`We tell ${day.school} right away and ask the next sub. They never see why.`}</Text>
      <ChoiceRows options={REASONS} selected={reason} onPress={setReason} />
      {largeText && thin}
    </Screen>
  );
}
