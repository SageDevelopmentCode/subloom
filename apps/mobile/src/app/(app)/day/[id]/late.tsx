import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DayGate } from '@/components/day/day-gate';
import { Button } from '@/components/ui/button';
import { ChoiceRows } from '@/components/ui/choices';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { sayOnWay } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { subPhase, type OnWay } from '@/lib/on-shift';
import { dayInside, hoursWords, todayAt, type SubDay } from '@/lib/shifts';

/** "On your way?" An alert opens it 20 minutes before the start. */
export default function OnYourWay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays } = useDays();
  const now = useDaysNow();
  return (
    <DayGate list={subDays} id={id}>
      {(day) => (['before', 'soon'].includes(subPhase(day, now)) ? <Ask day={day} now={now} /> : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />)}
    </DayGate>
  );
}

const HOW = [
  { value: 'almost', label: 'Almost there', icon: 'pin' },
  { value: 'late_10', label: '10 minutes late', icon: 'clock' },
  { value: 'late_20', label: '20 minutes late', icon: 'clock' },
  { value: 'cannot', label: 'I cannot come', icon: 'close' },
] as const;

function Ask({ day, now }: { day: SubDay; now: number }) {
  const { doing, problem, run } = useDayAction();
  const [how, setHow] = useState<OnWay | 'cannot' | null>(day.times?.on_way ?? null);
  const [done, setDone] = useState(false);
  async function send() {
    if (!how) return;
    if (how === 'cannot') return router.replace({ pathname: '/day/[id]/cannot', params: { id: day.id } });
    if (!(await run('tell', 'telling the school they are on the way', () => sayOnWay(day.id, how)))) return;
    haptics.success();
    setDone(true);
    setTimeout(() => router.dismissTo({ pathname: '/day/[id]', params: { id: day.id } }), 420);
  }
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="On your way?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={how === 'cannot' ? 'Go on' : 'Tell the school'} busyLabel="Telling them" busy={doing === 'tell'} done={done ? 'They know' : null} disabled={!how} onPress={send} />
        </>
      }>
      <Text type="lead">{`${day.school} expects you ${dayInside(day.day, todayAt(now, day.offset))} at ${hoursWords(day).split(' ')[0]}.`}</Text>
      <ChoiceRows options={HOW} selected={how} onPress={setHow} />
    </Screen>
  );
}
