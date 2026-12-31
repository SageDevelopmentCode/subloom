import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { RestingHero } from '@/components/art/resting-scene';
import { Facts, type Fact } from '@/components/day/facts';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Steps } from '@/components/safety/steps';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Callout, Note, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { canAnswerMark, subPhase } from '@/lib/on-shift';
import { openProblem, sumOwed } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { moneyWords } from '@/lib/rate';
import { report } from '@/lib/report';
import { endOfPhone, pauseOf, pauseSteps, pauseWords, type TeamPause } from '@/lib/safety';
import { askForCall } from '@/lib/safety-api';
import { useSession } from '@/lib/session';
import { dayInside, inGroups, needsSub, subLine, dayLine, todayAt } from '@/lib/shifts';
import { useAction } from '@/lib/use-action';
import { useWatch } from '@/lib/use-watch';

/** The first screen while our team has someone paused: why, what they can do, and when it is decided. */
export default function PausedScreen() {
  const { account } = useSession();
  const pause = pauseOf(account);
  return pause ? <Paused pause={pause} /> : null;
}

function Paused({ pause }: { pause: TeamPause }) {
  const { account, refresh } = useSession();
  const { refresh: refreshDays } = useDays();
  const look = useWatch('/paused');
  const now = useDaysNow(30_000);
  const { doing, problem, run } = useAction(refresh);
  const [pulling, setPulling] = useState(false);
  const [pullProblem, setPullProblem] = useState<string | null>(null);
  const userId = account?.profile.id ?? '';
  const school = account?.profile.role === 'school';
  const { title, line } = pauseWords(pause, school);
  // The flower closes the first time they see this, and rests after that.
  const [closes] = useState(() => {
    const key = `paused:${pause.id}`;
    const first = !seenMoments(userId).includes(key);
    if (first) markMomentsSeen(userId, [{ key }]);
    return first;
  });
  const late = Date.parse(pause.decide_by) <= now;
  const phone = endOfPhone(account?.profile.phone);
  // Something new from our team since they last wrote.
  const asked = !!pause.question && (!pause.said_at || pause.said_at < pause.asked_at!);

  async function pull() {
    setPulling(true);
    try {
      await Promise.all([look(), refreshDays()]);
      setPullProblem(null);
    } catch (error) {
      report(error, 'checking on a pause');
      setPullProblem(explainBriefly(error));
    } finally {
      setPulling(false);
    }
  }

  async function ring() {
    if (await run('call', 'asking for a call', askForCall)) haptics.press();
  }

  const facts: Fact[] = [
    ...(pause.off > 0 ? [{ icon: 'calendar', tint: 2, title: pause.off === 1 ? '1 booked day is off' : `${pause.off} booked days are off`, line: school ? 'We told your subs' : 'It never counts on your record' } as const] : []),
    { icon: 'lock', tint: 3, title: school ? 'Your subs are not told why' : 'Schools are not told why', line: school ? 'Only that you are paused, if they lose a day' : 'Only that you are paused, if they lose you for a day' },
  ];
  const wrong = problem ?? pullProblem;

  return (
    <Screen
      gap={14}
      hero={<RestingHero closes={closes} />}
      refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}
      footer={
        <>
          {wrong && <Problem>{wrong}</Problem>}
          <Button kind={pause.said_at && !asked ? 'secondary' : 'primary'} label={asked ? 'Answer our team' : pause.said_at ? 'See or change your side' : 'Tell us your side'} onPress={() => router.push('/paused/side')} />
          {pause.call_at ? (
            <Note icon="phone">{phone ? `We call you at the number ending in ${phone}` : 'We call you'}</Note>
          ) : (
            <Button kind="secondary" label="Ask us to call" busyLabel="Telling them" busy={doing === 'call'} onPress={ring} />
          )}
        </>
      }>
      <AtWork />
      <View style={styles.heading} accessible>
        <Text type="title" style={styles.center}>
          {title}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {line}
        </Text>
      </View>
      {pause.question && (
        <Card style={styles.asks} accessible>
          <Text type="note">From our team</Text>
          <Text type="lead" selectable>
            {pause.question}
          </Text>
        </Card>
      )}
      {late && <Callout icon="clock">This takes longer than we said. We are sorry. It is still on our list.</Callout>}
      <Steps steps={pauseSteps(pause, now)} />
      <Facts facts={facts} />
      <Open school={school} now={now} />
    </Screen>
  );
}

/** They are with a class right now. The kids come before anything else on this page. */
function AtWork() {
  const { subDays } = useDays();
  const now = useDaysNow();
  const day = subDays?.find((one) => subPhase(one, now) === 'on');
  if (!day) return null;
  return (
    <Card style={styles.now}>
      <View style={styles.row} accessible>
        <Icon name="heart" size={24} color={Colors.waitInk} />
        <View style={styles.fill}>
          <Text type="strong">{day.stop ? 'Stay with the kids for now' : 'You are still at work'}</Text>
          <Text type="lead">{day.stop ? `${day.school} knows. Clock out once someone takes over. Your hours are saved.` : `Clock out at ${day.school} when you are done.`}</Text>
        </View>
      </View>
      <Button kind="secondary" label="Open this day" onPress={() => router.push({ pathname: '/day/[id]', params: { id: day.id } })} />
    </Card>
  );
}

/** What stays open while they wait: days to settle, what is owed, and their account. */
function Open({ school, now }: { school: boolean; now: number }) {
  const { schoolDays, subDays, marks } = useDays();
  const { pay } = usePays();
  const owed = sumOwed(pay?.days ?? []);
  const asked = pay?.days.filter((day) => openProblem(day)).length ?? 0;
  const days = school
    ? inGroups((schoolDays ?? []).filter(({ status }) => status === 'booked'), now).yours.map((day) => ({ id: day.id, title: dayLine(day, now), line: `${day.teacher.room ?? day.teacher.name}, ${dayInside(day.day, todayAt(now, day.offset))}` }))
    : (subDays ?? []).filter((day) => day.status === 'booked' && needsSub(day, now) && subPhase(day, now) !== 'on' && subPhase(day, now) !== 'soon').map((day) => ({ id: day.id, title: subLine(day, now), line: `${day.school}, ${dayInside(day.day, todayAt(now, day.offset))}` }));
  const sides = marks.filter((mark) => canAnswerMark(mark, now));
  return (
    <RowGroup>
      {days.map(({ id, title, line }, i) => (
        <ProfileRow key={id} first={i === 0} name={`day:${id}`} icon="clock" tint={0} label={title} note={line} onPress={() => router.push({ pathname: '/day/[id]', params: { id } })} />
      ))}
      {sides.map((mark, i) => (
        <ProfileRow key={mark.id} first={days.length + i === 0} name={`mark:${mark.id}`} icon="flag" tint={0} label={mark.kind === 'no_show' ? 'Were you there?' : 'Did you cancel late?'} note={`${mark.school}, ${dayInside(mark.day, todayAt(now, mark.offset))}`} onPress={() => router.push({ pathname: '/day/mark/[id]', params: { id: mark.id } })} />
      ))}
      <ProfileRow
        first={days.length + sides.length === 0}
        name="pay"
        icon="cash"
        tint={4}
        label={school ? 'Pay' : 'My pay'}
        note={owed > 0 ? (school ? `You owe ${moneyWords(owed)}` : `Schools owe you ${moneyWords(owed)}. A pause never changes that`) : asked > 0 ? 'Something needs an answer' : 'Nothing is owed right now'}
        onPress={() => router.push('/pay')}
      />
      <ProfileRow name="settings" icon="sliders" tint={2} label="Settings" note="Sign out, or delete your account" onPress={() => router.push('/settings')} />
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  heading: { gap: 5 },
  asks: { gap: 3, borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  now: { gap: 12, borderColor: Colors.gold, backgroundColor: Colors.sun, boxShadow: `0 3px 0 ${Colors.sunEdge}` },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
});
