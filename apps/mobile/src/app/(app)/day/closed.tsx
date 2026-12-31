import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { EveryoneKnows } from '@/components/art/everyone-knows';
import { flowerOf } from '@/components/bench/flowers';
import { Actions, call, type Action } from '@/components/day/actions';
import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { ShortPayChoice } from '@/components/day/short-pay';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceChips } from '@/components/ui/choices';
import { Icon } from '@/components/ui/icon';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { onBench } from '@/lib/bench';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { closeDays, openDaysAgain } from '@/lib/days-api';
import { closing, countSubs, daysToClose, namesOf, type Closing, type ShortPay } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { usePayAction } from '@/lib/pays';
import { dateWords, dayInside, daysInside, dayWords, hoursWords, todayAt, type SchoolDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName, toggle } from '@/lib/sub-options';

type Closed = { days: string[]; before: Closing };

/** A snow day, a leak, a holiday: pick the days, see who is booked, and tell all of them in one tap. */
export default function SchoolIsClosed() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  const { schoolDays, closed, offset, loadError } = useDays();
  const now = useDaysNow();
  const [done, setDone] = useState<Closed | null>(null);
  if (done) return <Told {...done} today={todayAt(now, offset)} />;
  if (!schoolDays) {
    return (
      <Screen header={<PlainHeader title="School is closed" back="/days" />}>
        {loadError ? <Problem>No connection. Try again in a moment.</Problem> : <EmptyResult opacity={1} />}
      </Screen>
    );
  }
  return <Pick key={day} first={day && !closed.includes(day) ? [day] : []} days={schoolDays} closed={closed} now={now} today={todayAt(now, offset)} onDone={setDone} />;
}

type PickProps = { first: string[]; days: readonly SchoolDay[]; closed: readonly string[]; now: number; today: string; onDone: (closed: Closed) => void };

function Pick({ first, days, closed, now, today, onDone }: PickProps) {
  const { doing, problem, run } = usePayAction();
  const screen = useRef<ScreenHandle>(null);
  const [some, setSome] = useState(first);
  const [pay, setPay] = useState<ShortPay | null>(null);
  const [asksPay, setAsksPay] = useState(false);
  const [sure, setSure] = useState(false);
  const all = daysToClose(today, days, []).filter((one) => !closed.includes(one));
  const picked = some.filter((one) => all.includes(one)).sort();
  const what = closing(days, picked, now);
  const { told, short, asked, here } = what;
  const subs = countSubs(told);
  const needsPay = short.length > 0 && !pay;

  async function close() {
    let answer = { told: 0, stayed: 0 };
    const worked = await run('close', 'closing the school for a day', async () => {
      answer = await closeDays(picked, short.length > 0 ? pay! : undefined);
    });
    if (!worked) return;
    setSure(false);
    if (answer.told + answer.stayed > 0) return onDone({ days: picked, before: what });
    haptics.press();
    router.dismissTo('/days');
  }
  function next() {
    if (needsPay) {
      haptics.error();
      setAsksPay(true);
      AccessibilityInfo.announceForAccessibility('Say if you pay for the short notice.');
      screen.current?.scrollToEnd();
      return;
    }
    if (told.length > 0) setSure(true);
    else void close();
  }

  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title="School is closed" back="/days" />}
      footer={
        <>
          {problem && !sure && <Problem>{problem}</Problem>}
          {asksPay && needsPay && <Problem>Say if you pay for the short notice.</Problem>}
          {picked.length > 0 && (
            <SlimCallout icon="heart" end={told.length > 0 ? 'Never counts against them' : null} spoken={told.length > 0 ? 'Subs hear it right away. It never counts against them.' : 'We ask nobody for a closed day.'}>
              {told.length > 0 ? 'Told right away' : 'We ask nobody for a closed day'}
            </SlimCallout>
          )}
          <Button label={subs > 0 ? `Close and cancel ${subs === 1 ? firstName(told[0].name ?? '1 sub') : `${subs} subs`}` : 'Mark us closed'} busyLabel="One moment" busy={doing === 'close' && !sure} disabled={picked.length === 0} onPress={next} />
        </>
      }>
      <Text type="strong" accessibilityRole="header">
        Which days?
      </Text>
      <ChoiceChips options={all.map((one) => ({ value: one, label: dayWords(one, today) }))} selected={picked} onPress={(one) => setSome(toggle(picked, one))} />
      {here.map((day) => (
        <StillHere key={day.id} day={day} />
      ))}
      {picked.length > 0 && (told.length + asked.length > 0 ? <Affected days={[...told, ...asked]} today={today} /> : here.length === 0 && <Text type="lead" color="muted">{`No subs are booked ${picked.length > 1 ? 'then' : dayInside(picked[0], today)}.`}</Text>)}
      {short.length > 0 && (
        <Animated.View entering={soft(FadeInDown.duration(200))}>
          <ShortPayChoice days={short} some={short.length < told.length} picked={pay} onPick={setPay} wrong={asksPay && needsPay} />
        </Animated.View>
      )}
      <AlreadyClosed days={closed} today={today} />
      <ConfirmSheet
        open={sure}
        title={`Close ${daysInside(picked, today)}?`}
        line={`We tell ${namesOf(told)} right away. ${asked.length > 0 ? 'We stop asking for the other days. ' : ''}If you open again, you have to ask your bench again.`}
        yes={`Close and tell ${subs > 1 ? 'them' : namesOf(told)}`}
        no="Go back"
        busy={doing === 'close'}
        problem={problem}
        onYes={close}
        onClose={() => setSure(false)}
      />
    </Screen>
  );
}

/** Who it is about, so nobody is a surprise. */
function Affected({ days, today }: { days: readonly SchoolDay[]; today: string }) {
  const { matches } = useMatches();
  const bench = onBench(matches ?? []);
  return (
    <Animated.View entering={soft(FadeInDown.duration(200))}>
      <Card style={styles.list}>
        {days.map((day, i) => {
          const booked = day.status === 'booked';
          const { art: Flower } = flowerOf(bench.findIndex(({ id }) => id === day.match_id));
          return (
            <View key={day.id} style={[styles.row, i > 0 && styles.line]} accessible>
              <View style={styles.mark}>{booked ? <Flower width={34} height={34} /> : <Icon name="clock" size={20} color={Colors.field} />}</View>
              <View style={styles.fill}>
                <Text type="strong">{booked ? firstName(day.name ?? 'Your sub') : 'Nobody yet. We stop asking'}</Text>
                <Text type="body" color="muted">
                  {`${dayWords(day.day, today)}, ${hoursWords(day)} · ${day.teacher.room ?? day.teacher.name}`}
                </Text>
              </View>
            </View>
          );
        })}
      </Card>
    </Animated.View>
  );
}

/** With the kids right now. A tap on a phone must not send them away. */
function StillHere({ day }: { day: SchoolDay }) {
  const { matches } = useMatches();
  const name = firstName(day.name ?? 'Your sub');
  const chat = matches?.some(({ id, status, unavailable }) => id === day.match_id && status !== 'ended' && !unavailable);
  const actions: Action[] = [
    ...(day.phone ? [{ icon: 'phone', label: `Call ${name}`, onPress: () => call(day.phone!) } as const] : []),
    ...(chat ? [{ icon: 'chat', label: 'Message', spoken: `Message ${name}`, onPress: () => router.push({ pathname: '/chat/[id]', params: { id: day.match_id! } }) } as const] : []),
  ];
  return (
    <Card style={styles.here}>
      <View accessible>
        <Text type="big">{`${name} is with the kids now`}</Text>
        <Text type="lead">Talk to them first. They stay booked until they clock out, and get paid for their hours.</Text>
      </View>
      {actions.length > 0 && <Actions actions={actions} />}
    </Card>
  );
}

/** Days marked before. Opening again is one tap and a yes, because nobody comes back by themselves. */
function AlreadyClosed({ days, today }: { days: readonly string[]; today: string }) {
  const { doing, problem, run } = useDayAction();
  const [asking, setAsking] = useState<string | null>(null);
  // The words stay while the sheet goes away.
  const [last, setLast] = useState(today);
  async function open() {
    if (!(await run('open', 'opening the school again', () => openDaysAgain([last])))) return;
    haptics.success();
    setAsking(null);
  }
  return (
    <>
      {days.length > 0 && (
        <View style={styles.closed}>
          <Text type="note" accessibilityRole="header">
            Closed now
          </Text>
          <Card style={styles.list}>
            {[...days].sort().map((day, i) => (
              <View key={day} style={[styles.row, i > 0 && styles.line]}>
                <Text type="strong" style={styles.fill}>
                  {dayWords(day, today)}
                </Text>
                <TextLink label="We are open" onPress={() => (setLast(day), setAsking(day))} />
              </View>
            ))}
          </Card>
        </View>
      )}
      <Sheet open={!!asking} title={`Open ${dayInside(last, today)}?`} onClose={() => setAsking(null)}>
        <Text type="lead">Subs you cancelled do not come back by themselves. If a teacher is out, ask your bench again.</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="We are open" busyLabel="One moment" busy={doing === 'open'} onPress={open} />
        <Button kind="secondary" label="Stay closed" disabled={!!doing} onPress={() => setAsking(null)} />
      </Sheet>
    </>
  );
}

/** Everyone has heard it. The small warm moment is only for when nothing is left to do. */
function Told({ days, before: { told, here }, today }: Closed & { today: string }) {
  const { matches } = useMatches();
  const { schoolDays } = useDays();
  const bench = onBench(matches ?? []);
  const still = here.filter(({ id }) => schoolDays?.find((day) => day.id === id)?.status !== 'cancelled');
  const all = told.length > 0 && still.length === 0;
  const places = [...new Set(told.map(({ match_id }) => bench.findIndex(({ id }) => id === match_id)))];
  const title = all ? 'Everyone knows' : still.length > 0 ? 'One thing is left' : 'You are closed';
  const line = `You are closed ${daysInside(days, today)}.${told.length > 0 ? ` We told ${namesOf(told)}.` : ''}`;
  useEffect(() => {
    if (all) haptics.success();
    AccessibilityInfo.announceForAccessibility(`${title}. ${line}`);
    // Once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen gap={16} header={<PlainHeader title={days.length > 1 ? 'Closed' : dateWords(days[0])} back="/days" />} footer={<Button label="Done" onPress={() => router.dismissTo('/days')} />}>
      {all && <EveryoneKnows places={places} />}
      <View accessible style={all && styles.center}>
        <Text type="title" style={all && styles.middle}>
          {title}
        </Text>
        <Text type="lead" color="muted" style={all && styles.middle}>
          {line}
        </Text>
      </View>
      {still.map((day) => (
        <StillHere key={day.id} day={day} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { gap: 0, paddingVertical: 2 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  line: { borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  mark: { width: 36, alignItems: 'center' },
  here: { gap: 12, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  closed: { gap: 8, paddingTop: 8 },
  center: { alignItems: 'center' },
  middle: { textAlign: 'center' },
});
