import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { DayGate } from '@/components/day/day-gate';
import { PickHours } from '@/components/day/pick-hours';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors } from '@/constants/theme';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { answerHours, setHours as saveHours, settleHours } from '@/lib/days-api';
import { haptics } from '@/lib/haptics';
import { claimed, sameMinute, schoolPhase, spanWords } from '@/lib/on-shift';
import { useSession } from '@/lib/session';
import { dayWords, hoursWords, todayAt, type SchoolDay, type SubDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';

/** "Is this right?" The hours of a day, until both sides agree. */
export default function Hours() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account } = useSession();
  const { schoolDays, subDays } = useDays();
  const now = useDaysNow();
  // Their own answer changes the day under this page. Where to go next is up to the page then.
  const [busy, setBusy] = useState(false);
  const back = busy ? null : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />;
  if (account?.profile.role === 'school') {
    return (
      <DayGate list={schoolDays} id={id}>
        {(day) => {
          const phase = day.status === 'booked' ? schoolPhase(day, now) : null;
          return phase === 'check' ? <Check day={day} now={now} onBusy={setBusy} /> : phase === 'answered' ? <Differs day={day} onBusy={setBusy} /> : back;
        }}
      </DayGate>
    );
  }
  return <DayGate list={subDays} id={id}>{(day) => (day.times?.state === 'changed' ? <Answer day={day} onBusy={setBusy} /> : back)}</DayGate>;
}

const toDay = (id: string) => router.dismissTo({ pathname: '/day/[id]', params: { id } });
/** The hours are fine, so on to how it was. */
const toReview = (day: SchoolDay) => (day.review ? toDay(day.id) : router.replace({ pathname: '/day/[id]/review', params: { id: day.id } }));

type OnBusy = { onBusy: (busy: boolean) => void };

/** The school looks at what the clock says, once the day is over. */
function Check({ day, now, onBusy }: { day: SchoolDay; now: number } & OnBusy) {
  const { doing, problem, run } = useDayAction();
  const { times, offset } = day;
  const clock = claimed(day);
  const [hours, setHours] = useState(clock);
  const [changing, setChanging] = useState(false);
  const [words, setWords] = useState('');
  const [missing, setMissing] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const name = firstName(day.name ?? 'Your sub');
  const same = sameMinute(hours.from, clock.from) && sameMinute(hours.to, clock.to);

  async function send(came: boolean) {
    setWrong(null);
    if (came && Date.parse(hours.to) <= Date.parse(hours.from)) {
      haptics.error();
      return setWrong('The end has to be after the start.');
    }
    onBusy(true);
    const ok = await run(came ? 'send' : 'missing', 'checking the hours of a day', () => saveHours(day.id, came ? hours : null, words.trim()));
    if (!ok) return onBusy(false);
    setMissing(false);
    if (came) haptics.success();
    if (came) toReview(day);
    else toDay(day.id);
  }

  const about = !times?.in_at ? `${name} did not clock in. These are the booked hours.` : !times.out_at ? `${name} did not clock out. The end is what you booked.` : times.fixed ? `${name} changed a time by hand.` : null;
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="Is this right?" back="/days" />}
      footer={
        <>
          {(wrong || (problem && !missing)) && <Problem>{wrong ?? problem!}</Problem>}
          <Button label={same ? 'Yes, all right' : `Send to ${name}`} busyLabel="Saving" busy={doing === 'send'} onPress={() => send(true)} />
          {!changing && <Button kind="secondary" label="Change the hours" disabled={!!doing} onPress={() => setChanging(true)} />}
          {(changing || !times?.in_at) && <TextLink label={`${name} did not come`} disabled={!!doing} onPress={() => setMissing(true)} />}
        </>
      }>
      <Card style={styles.card}>
        <View accessible>
          <Text type="big">{name}</Text>
          <Text type="title" style={styles.hours}>
            {spanWords(hours, offset)}
          </Text>
          <Text type="body" color="muted">{`${dayWords(day.day, todayAt(now, offset))}, booked ${hoursWords(day)}`}</Text>
        </View>
        {changing && (
          <Animated.View entering={soft(FadeInDown.duration(220))} style={styles.change}>
            <PickHours value={hours} onChange={setHours} day={day} now={now} />
            <TextField name="words" label="What was it? (optional)" placeholder="Came at 8:10" value={words} onChangeText={setWords} maxLength={500} />
          </Animated.View>
        )}
      </Card>
      {about && <Note icon="clock">{about}</Note>}
      {times?.note && (
        <Card style={styles.note}>
          <Text type="note">{times.went === 'happened' ? 'What happened' : `Note from ${name}`}</Text>
          <Text type="lead">{times.note}</Text>
        </Card>
      )}
      <Note icon="calendar">No answer in 2 days? We use these times.</Note>
      <ConfirmSheet
        open={missing}
        title={`${name} did not come?`}
        line={`We ask ${name} first. They have 2 days to answer before it counts.`}
        yes={`${name} did not come`}
        no="Go back"
        busy={doing === 'missing'}
        problem={problem}
        onYes={() => send(false)}
        onClose={() => setMissing(false)}
      />
    </Screen>
  );
}

/** Both times under each other, with the words that came with them. */
function Sides({ sides }: { sides: { who: string; hours: string; words: string | null }[] }) {
  return (
    <Card style={styles.sides}>
      {sides.map(({ who, hours, words }, i) => (
        <View key={who} style={[styles.side, i > 0 && styles.line]} accessible>
          <Text type="note">{who}</Text>
          <Text type="big">{hours}</Text>
          {!!words && <Text type="lead">{`“${words}”`}</Text>}
        </View>
      ))}
    </Card>
  );
}

/** The sub looks at what the school says. */
function Answer({ day, onBusy }: { day: SubDay } & OnBusy) {
  const { doing, problem, run } = useDayAction();
  const screen = useRef<ScreenHandle>(null);
  const [no, setNo] = useState(false);
  const [words, setWords] = useState('');
  const [tried, setTried] = useState(false);
  const times = day.times!;
  async function send(agree: boolean) {
    if (!agree && !words.trim()) {
      setTried(true);
      return screen.current?.reveal('words', 'Say what is not right.');
    }
    onBusy(true);
    if (!(await run(agree ? 'yes' : 'no', 'answering about the hours', () => answerHours(day.id, agree, words.trim())))) return onBusy(false);
    haptics.success();
    toDay(day.id);
  }
  return (
    <Screen
      ref={screen}
      gap={14}
      header={<PlainHeader title="Is this right?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {no ? (
            <Button label="Send to the school" busyLabel="Sending" busy={doing === 'no'} onPress={() => send(false)} />
          ) : (
            <>
              <Button label="Yes, they are right" busyLabel="Saving" busy={doing === 'yes'} onPress={() => send(true)} />
              <Button kind="secondary" label="Not right" disabled={!!doing} onPress={() => setNo(true)} />
            </>
          )}
        </>
      }>
      <Sides
        sides={[
          { who: day.school, hours: spanWords({ from: times.said_in!, to: times.said_out! }, day.offset), words: times.said_words },
          { who: times.in_at ? 'You' : 'Booked', hours: spanWords(claimed(day), day.offset), words: null },
        ]}
      />
      {no && (
        <TextField
          name="words"
          label="What is not right?"
          placeholder="I was at the side door at 7:50"
          value={words}
          onChangeText={setWords}
          error={tried && !words.trim() ? 'Say what is not right.' : null}
          multiline
          maxLength={500}
          autoFocus
        />
      )}
      <Note icon="shield">Can&apos;t agree? Our team looks at both sides.</Note>
    </Screen>
  );
}

/** The sub said no, so the school looks once more. */
function Differs({ day, onBusy }: { day: SchoolDay } & OnBusy) {
  const { doing, problem, run } = useDayAction();
  const times = day.times!;
  const name = firstName(day.name ?? 'Your sub');
  async function send(agree: boolean) {
    onBusy(true);
    if (!(await run(agree ? 'yes' : 'team', 'settling the hours', () => settleHours(day.id, agree)))) return onBusy(false);
    haptics.success();
    if (agree) toReview(day);
    else toDay(day.id);
  }
  return (
    <Screen
      gap={14}
      header={<PlainHeader title={`${name} sees it differently`} back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={`Use ${name}'s hours`} busyLabel="Saving" busy={doing === 'yes'} onPress={() => send(true)} />
          <Button kind="secondary" label="Ask our team to look" busyLabel="Sending" busy={doing === 'team'} disabled={doing === 'yes'} onPress={() => send(false)} />
        </>
      }>
      <Sides
        sides={[
          { who: name, hours: spanWords(claimed(day), day.offset), words: times.sub_words },
          { who: 'You', hours: spanWords({ from: times.said_in!, to: times.said_out! }, day.offset), words: times.said_words },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  hours: { fontSize: 32, lineHeight: 42 },
  change: { gap: 14 },
  note: { gap: 3 },
  sides: { gap: 0, paddingVertical: 4 },
  side: { gap: 1, paddingVertical: 11 },
  line: { borderTopWidth: 1, borderTopColor: Colors.lineSoft },
});
