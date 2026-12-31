import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Actions, call } from '@/components/day/actions';
import { DayGate } from '@/components/day/day-gate';
import { PickHours } from '@/components/day/pick-hours';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/choices';
import { Note, Problem, SlimCallout } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { shortTime, spanWords, subPhase, type Went } from '@/lib/on-shift';
import { report } from '@/lib/report';
import { hoursWords, payWords, type SubDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { useLargeText } from '@/lib/use-large-text';

/** The end of the day, or the times of one they forgot to clock. */
export default function ClockOut() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { subDays } = useDays();
  const now = useDaysNow();
  // It was right when it opened. Their own tap changes the day under it, and must not send them away.
  const [leaving, setLeaving] = useState(false);
  return (
    <DayGate list={subDays} id={id}>
      {(day) =>
        leaving || ['on', 'forgot'].includes(subPhase(day, now)) ? <Form day={day} now={now} onLeave={setLeaving} /> : <Redirect href={{ pathname: '/day/[id]', params: { id } }} />
      }
    </DayGate>
  );
}

/** Clocking out sooner than this before the end asks first. */
const EARLY = 20 * 60 * 1000;

const WENT = [
  { value: 'good', label: 'Good day' },
  { value: 'happened', label: 'Something happened' },
] as const;

function Form({ day, now, onLeave }: { day: SubDay; now: number; onLeave: (leaving: boolean) => void }) {
  const { tap, skew } = useDays();
  const { matches } = useMatches();
  const largeText = useLargeText();
  const screen = useRef<ScreenHandle>(null);
  const cameIn = day.times?.in_at ?? null;
  // Long after the day there is no "now" to clock out at, so both times are theirs to say.
  const [byHand, setByHand] = useState(() => subPhase(day, now) === 'forgot');
  const [hours, setHours] = useState(() => ({ from: cameIn ?? day.starts_at, to: byHand ? day.ends_at : new Date(now).toISOString() }));
  const [went, setWent] = useState<Went>('good');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const match = matches?.find(({ id, status }) => id === day.match_id && status === 'bench');
  const phone = match?.school?.phone;
  const shown = byHand ? hours : { from: hours.from, to: new Date(now).toISOString() };
  const noteError = tried && went === 'happened' && !note.trim() ? 'Write what happened, in a few words.' : null;
  const order = Date.parse(shown.to) - Date.parse(shown.from) >= 60_000;

  // The kids' details close for good, so a slip of the thumb must not end the day.
  const told = day.times?.leaving;
  const early = !!cameIn && Date.parse(day.ends_at) - Date.parse(shown.to) > EARLY;

  async function clockOut(sure = false) {
    setTried(true);
    if (went === 'happened' && !note.trim()) return screen.current?.reveal('note', 'Write what happened, in a few words.');
    if (byHand && !order) {
      haptics.error();
      return setProblem('The end has to be after the start.');
    }
    if (early && !told?.taken_at && !sure) return setAsking(true);
    setAsking(false);
    setBusy(true);
    setProblem(null);
    onLeave(true);
    try {
      const at = byHand ? hours.to : new Date(Date.now() + skew).toISOString();
      await tap({ shift: day.id, out: { at, came_in: byHand || !cameIn ? hours.from : null, went, note: note.trim() } });
      // Something hard, or having to leave, is no moment for petals.
      router.replace({ pathname: went === 'happened' || told ? '/day/[id]' : '/day/[id]/done', params: { id: day.id } });
    } catch (error) {
      report(error, 'clocking out');
      haptics.error();
      setProblem(explainBriefly(error));
      onLeave(false);
      setBusy(false);
    }
  }

  const closes = !!cameIn && (
    <SlimCallout icon="lock" spoken="Allergies and pickup close when you clock out.">
      Kids&apos; details close after this
    </SlimCallout>
  );
  return (
    <Screen
      ref={screen}
      gap={16}
      header={<PlainHeader title="How did it go?" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label={byHand && !cameIn ? 'Send my times' : 'Clock out'} busyLabel="Saving" busy={busy} onPress={() => void clockOut()} />
        </>
      }
      smallPrint={!largeText && closes}>
      <Segmented options={WENT} selected={went} onPress={setWent} />
      {went === 'happened' && (
        <Animated.View entering={soft(FadeInDown.duration(200))} style={styles.hard}>
          <Note icon="phone">Call the school first. They also get your note right away.</Note>
          {phone && <Actions actions={[{ icon: 'phone', label: 'Call the school', onPress: () => call(phone) }]} />}
        </Animated.View>
      )}
      <TextField
        name="note"
        label={went === 'happened' ? 'What happened?' : 'A note for the teacher (optional)'}
        placeholder={went === 'happened' ? 'Say what, when, and who was there' : 'We read chapter 3. Math is on the desk.'}
        value={note}
        onChangeText={setNote}
        error={noteError}
        multiline
        maxLength={1000}
      />
      <Card style={styles.time}>
        <View style={styles.row}>
          <View style={styles.fill} accessible>
            <Text type="big">{spanWords(shown, day.offset)}</Text>
            <Text type="body" color="muted">{told ? `You get paid for these hours, $${day.rate} an hour` : `Booked ${hoursWords(day)} · ${payWords(day.rate, [day])}`}</Text>
          </View>
          {!byHand && (
            <TextLink
              label="Fix time"
              onPress={() => {
                setHours(shown);
                setByHand(true);
              }}
            />
          )}
        </View>
        {byHand && <PickHours value={hours} onChange={setHours} day={day} now={now} />}
      </Card>
      {largeText && closes}
      <Sheet open={asking} title={told ? 'Is someone with the kids?' : 'Leaving early?'} onClose={() => setAsking(false)}>
        <Text type="lead">{told ? `Nobody at ${day.school} told us yet. Stay until someone is there.` : `You are booked until ${shortTime(day.ends_at, day.offset)}. Stay with the kids until someone takes over.`}</Text>
        {!told && !day.stop && (
          <Button
            label="Tell the school first"
            onPress={() => {
              setAsking(false);
              router.replace({ pathname: '/day/[id]/leave', params: { id: day.id } });
            }}
          />
        )}
        <Button kind="secondary" danger label={told ? 'Yes. Clock out' : 'Clock out now'} onPress={() => void clockOut(true)} />
        <Button kind={told ? 'primary' : 'secondary'} label="Stay" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hard: { gap: 10 },
  time: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  fill: { flexGrow: 1, flexShrink: 1 },
});
