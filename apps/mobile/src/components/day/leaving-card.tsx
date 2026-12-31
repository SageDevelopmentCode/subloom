import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { call } from '@/components/day/actions';
import { TimeLeft } from '@/components/day/time-left';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { askRest, stayAfterAll, takeOver } from '@/lib/days-api';
import { canAskRest, goingWords, leavingWords, restWords } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { isOver, needsTakeOver, type SchoolDay, type SubDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';

const toDay = (id: string) => router.push({ pathname: '/day/[id]', params: { id } });

// For the school ---------------------------------------------------------------------------------------

/** The sub has to leave before the end. Who is with the kids comes before everything else. */
export function LeavingCard({ day, now }: { day: SchoolDay; now: number }) {
  const { schoolDays, closed } = useDays();
  const { doing, problem, run } = useDayAction();
  const leaving = day.times?.leaving;
  if (!leaving || isOver(day, now)) return null;
  const { title, line } = leavingWords(day, now);
  const rest = schoolDays?.find(({ id }) => id === day.rest) ?? null;
  const open = needsTakeOver(day, now);
  const canAsk = !rest && canAskRest(day, now) && !closed.includes(day.day);
  async function ask() {
    let made: string | null = null;
    if (!(await run('rest', 'asking for the rest of a day', async () => void (made = await askRest(day.id))))) return;
    haptics.success();
    if (made) toDay(made);
  }
  return (
    <Animated.View key={title} entering={soft(FadeInDown.duration(240))}>
      <Card style={[styles.card, open && styles.needs]}>
        <View style={styles.title} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive" accessibilityLabel={`${title}. ${line}`}>
          <Text type="big" style={styles.grow}>
            {title}
          </Text>
          {open && !day.times!.out_at && leaving.leave_by && Date.parse(leaving.leave_by) > now && <TimeLeft until={leaving.leave_by} now={now} />}
        </View>
        <Text type="lead">{line}</Text>
        {rest && <Text type="bodyBold">{restWords(rest)}</Text>}
        {rest && <Button kind="secondary" label={rest.status === 'asking' ? 'See who we are asking' : 'See the rest of the day'} onPress={() => toDay(rest.id)} />}
        {canAsk && <Button kind="secondary" label="Ask my bench for the rest" busyLabel="Asking" busy={doing === 'rest'} onPress={ask} />}
        {problem && <Problem>{problem}</Problem>}
      </Card>
    </Animated.View>
  );
}

/** The one big button. While the sub is still there it asks once more, because they go when they hear it. */
export function TakeOver({ day }: { day: SchoolDay }) {
  const { doing, problem, run } = useDayAction();
  const [asking, setAsking] = useState(false);
  const name = firstName(day.name ?? 'your sub');
  const gone = !!day.times?.out_at;
  async function safe() {
    if (!(await run('safe', 'saying that someone is with the kids', () => takeOver(day.id)))) return;
    haptics.success();
    setAsking(false);
  }
  return (
    <>
      {problem && !asking && <Problem>{problem}</Problem>}
      <Button label="Someone is with the kids" busyLabel="One moment" busy={doing === 'safe' && !asking} onPress={() => (gone ? void safe() : setAsking(true))} />
      <Sheet open={asking} title="Is someone with the kids now?" onClose={() => setAsking(false)}>
        <Text type="lead">{`We tell ${name} they can go, right away.`}</Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label="Yes, someone is there" busyLabel={`Telling ${name}`} busy={doing === 'safe'} onPress={safe} />
        <Button kind="secondary" label="Not yet" disabled={!!doing} onPress={() => setAsking(false)} />
      </Sheet>
    </>
  );
}

// For the sub ------------------------------------------------------------------------------------------

/** They said they have to leave. What to do until someone comes, and when they can go. */
export function GoingCard({ day }: { day: SubDay }) {
  const { untold } = useDays();
  // Often, so "Not sent yet" shows a few seconds after the tap and not half a minute.
  const now = useDaysNow(2000);
  const { title, line } = goingWords(day, untold.includes(day.id), now);
  const free = !!day.times!.leaving!.taken_at;
  return (
    <Animated.View key={title} entering={soft(FadeInDown.duration(240))}>
      <Card style={[styles.card, !free && styles.stay]}>
        <View accessible accessibilityLiveRegion="assertive" style={styles.words}>
          <Text type="big">{title}</Text>
          <Text type="lead">{line}</Text>
        </View>
        {!free && <TextLink icon="clock" label="Change how long I can stay" onPress={() => router.push({ pathname: '/day/[id]/leave', params: { id: day.id } })} />}
      </Card>
    </Animated.View>
  );
}

/** Until someone is there: call, or stay after all. Clocking out stays close, for when someone walks in. */
export function GoingFooter({ day, phone, onClockOut }: { day: SubDay; phone: string | null; onClockOut: () => void }) {
  const { untold, tap } = useDays();
  const { doing, problem, run } = useDayAction();
  const waiting = untold.includes(day.id);
  async function stay() {
    const worked = await run('stay', 'saying they can stay after all', async () => {
      // The school never heard of it, so there is nothing to take back there.
      if (waiting) await tap({ shift: day.id, leave: null });
      else await stayAfterAll(day.id);
    });
    if (worked) haptics.success();
  }
  if (day.times!.leaving!.taken_at) return <Button label="Clock out" onPress={onClockOut} />;
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      {phone && <Button label="Call the school" onPress={() => call(phone)} />}
      <Button kind="secondary" label="I can stay" busyLabel="One moment" busy={doing === 'stay'} onPress={stay} />
      <TextLink label="Someone is here. Clock out" onPress={onClockOut} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, borderColor: Colors.mintEdge, backgroundColor: Colors.selected, boxShadow: `0 3px 0 ${Colors.mintEdge}` },
  needs: { borderColor: Colors.gold, backgroundColor: Colors.sun, boxShadow: `0 3px 0 ${Colors.sunEdge}` },
  stay: { paddingBottom: 6, borderColor: Colors.gold, backgroundColor: Colors.sun, boxShadow: `0 3px 0 ${Colors.sunEdge}` },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  grow: { flexGrow: 1, flexShrink: 1 },
  words: { gap: 3 },
});
