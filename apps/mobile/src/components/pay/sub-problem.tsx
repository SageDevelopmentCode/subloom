import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { PickHours } from '@/components/day/pick-hours';
import { Track, type Step } from '@/components/pay/track';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceTiles } from '@/components/ui/choices';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { sameMinute, spanWords } from '@/lib/on-shift';
import { centsOf, endedLine, openProblem, PROBLEMS, workedWords, type DayPay, type PayProblem, type ProblemKind } from '@/lib/pay';
import { payIsFixed, tellPayProblem } from '@/lib/pay-api';
import { usePayAction } from '@/lib/pays';
import { moneyWords, payCents } from '@/lib/rate';
import { dateWords } from '@/lib/shifts';
import { soft } from '@/lib/soft';

const about = (day: DayPay) => `${day.name}, ${dateWords(day.day)} · ${moneyWords(day.cents)}`;

/** What is wrong, in one tap and as few words as possible. */
export function SubAsks({ day, now, onSent }: { day: DayPay; now: number; onSent: () => void }) {
  const { doing, problem, run } = usePayAction();
  const screen = useRef<ScreenHandle>(null);
  // Only for a payment they have not answered: then we know what the school says it was.
  const last = day.payments.find(({ status }) => status === 'marked' || status === 'closed');
  const clock = { from: day.came_in, to: day.went_out };
  const [kind, setKind] = useState<ProblemKind | null>(null);
  const [hours, setHours] = useState(clock);
  const [got, setGot] = useState('');
  const [words, setWords] = useState('');
  const [wrong, setWrong] = useState<{ field: 'hours' | 'got' | 'words'; says: string } | null>(null);
  const cents = centsOf(got);
  const canHours = day.why === 'worked' && !!day.shift_id && !!day.starts_at && !day.checking;
  const options = PROBLEMS.filter(({ value }) => value !== 'hours' || canHours);
  const early = kind === 'not_paid' && !day.can_say_not_paid;
  const needsWords = kind === 'other' || (kind === 'amount' && !last);

  function check() {
    if (kind === 'hours' && Date.parse(hours.to) <= Date.parse(hours.from)) return { field: 'hours', says: 'The end has to be after the start.' } as const;
    if (kind === 'hours' && sameMinute(hours.from, clock.from) && sameMinute(hours.to, clock.to)) return { field: 'hours', says: 'Those are the hours we already have. Change what is wrong.' } as const;
    if (kind === 'amount' && last && cents === null) return { field: 'got', says: 'Enter what you got, such as 150.' } as const;
    if (kind === 'amount' && last && cents === 0) return { field: 'got', says: 'Nothing at all? Pick "Not paid yet".' } as const;
    if (kind === 'amount' && last && cents! >= last.cents) return { field: 'got', says: `It has to be less than ${moneyWords(last.cents)}.` } as const;
    if (needsWords && !words.trim()) return { field: 'words', says: 'Say what is wrong.' } as const;
    return null;
  }
  async function send() {
    if (!kind) return;
    const found = check();
    setWrong(found);
    if (found) {
      haptics.error();
      if (found.field !== 'hours') screen.current?.reveal(found.field, found.says);
      return;
    }
    const trouble = { kind, words: words.trim(), got: kind === 'amount' && last ? cents! : undefined, hours: kind === 'hours' ? hours : undefined };
    if (!(await run('send', 'telling about a pay problem', () => tellPayProblem(day.id, trouble)))) return;
    haptics.press();
    onSent();
  }
  const pick = (value: ProblemKind) => {
    setKind(value);
    setWrong(null);
  };
  const errorOf = (field: string) => (wrong?.field === field ? wrong.says : null);

  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title="What is wrong?" back="/pay" />}
      footer={
        <>
          {(problem || errorOf('hours')) && <Problem>{errorOf('hours') ?? problem!}</Problem>}
          <Button label="Send" busyLabel="Sending" busy={doing === 'send'} disabled={!kind || early} onPress={send} />
        </>
      }>
      <Text type="lead" color="muted">
        {about(day)}
      </Text>
      <ChoiceTiles columns={2} options={options} selected={kind ? [kind] : []} onPress={pick} />
      {kind === 'hours' && (
        <Animated.View entering={soft(FadeIn.duration(180))}>
          <Card style={styles.card}>
            <View style={styles.says} accessible>
              <Text type="body" color="muted" style={styles.fill}>
                Subloom says
              </Text>
              <Text type="strong">{spanWords(clock, day.offset)}</Text>
            </View>
            <PickHours value={hours} onChange={(value) => (setHours(value), setWrong(null))} day={{ day: day.day, starts_at: day.starts_at!, ends_at: day.ends_at!, offset: day.offset }} now={now} labels={['Real start', 'Real end']} />
            {/* Nothing to say until they changed one. */}
            {!(sameMinute(hours.from, clock.from) && sameMinute(hours.to, clock.to)) && <Text type="note">{`That would be ${moneyWords(Math.max(payCents(day.rate, (Date.parse(hours.to) - Date.parse(hours.from)) / 60_000), 0))}`}</Text>}
          </Card>
        </Animated.View>
      )}
      {kind === 'amount' && last && (
        <Animated.View entering={soft(FadeIn.duration(180))}>
          <TextField name="got" label="What did you get?" placeholder="150" keyboardType="decimal-pad" value={got} onChangeText={(text) => (setGot(text), setWrong(null))} error={errorOf('got')} maxLength={9} />
          {cents !== null && cents > 0 && cents < last.cents && (
            <View style={styles.rest}>
              <Note icon="cash">{`${moneyWords(last.cents - cents)} is owed again`}</Note>
            </View>
          )}
        </Animated.View>
      )}
      {early && <Note icon="clock">{`Give the school 3 days after ${day.why === 'worked' ? 'the hours are agreed' : 'they cancel'}. After that you can tell them here.`}</Note>}
      {kind && !early && (
        <Animated.View entering={soft(FadeIn.duration(180))}>
          <TextField
            name="words"
            label={needsWords ? 'Tell us more' : 'Anything to add? (optional)'}
            placeholder={kind === 'hours' ? 'I started at 7:45' : 'What did you expect?'}
            value={words}
            onChangeText={(text) => (setWords(text), setWrong(null))}
            error={errorOf('words')}
            multiline={needsWords}
            maxLength={500}
          />
        </Animated.View>
      )}
      <Track
        steps={[
          { label: 'School told', icon: 'send', state: 'next' },
          { label: 'They reply', icon: 'chat', state: 'next' },
          { label: 'Fixed', icon: 'leaf', state: 'next' },
        ]}
      />
    </Screen>
  );
}

/** What they said, in their own words again. */
function said({ kind, got_cents: got, real_in: from, real_out: to, words }: PayProblem, { offset, cents }: DayPay): { title: string; words: string | null } {
  if (kind === 'hours' && from && to) return { title: `The hours were ${spanWords({ from, to }, offset)}`, words };
  if (kind === 'amount') return { title: got ? `You got ${moneyWords(got)} of ${moneyWords(cents)}` : 'The amount is wrong', words };
  if (kind === 'not_paid') return { title: 'It did not arrive yet', words };
  return { title: 'You have a question', words };
}

const ANSWERS = { paid: 'It was paid. Can you look again?', reply: 'They answered you', team: 'They asked our team to look' };

/** Where their question stands. They can say it is fixed at any time. */
export function SubWaits({ day, onAgain }: { day: DayPay; onAgain: () => void }) {
  const { doing, problem: failed, run } = usePayAction();
  const { matches } = useMatches();
  const problem = day.problem!;
  const open = openProblem(day);
  const mine = said(problem, day);
  const { school_answer: answer } = problem;
  const waits = day.payments.find(({ status }) => status === 'marked');
  const chat = matches?.some(({ id }) => id === day.match_id);
  const steps: Step[] = [
    { label: 'School told', icon: 'send', state: 'done' },
    { label: answer === 'team' ? 'Our team looks' : 'They reply', icon: answer === 'team' ? 'shield' : 'chat', state: !open || (answer && answer !== 'team') ? 'done' : 'now' },
    { label: 'Fixed', icon: 'leaf', state: !open ? 'done' : answer && answer !== 'team' ? 'now' : 'next' },
  ];

  async function fixed() {
    if (await run('fixed', 'saying that a pay problem is fixed', () => payIsFixed(problem.id))) haptics.success();
  }
  return (
    <Screen
      gap={18}
      header={<PlainHeader title={open ? (answer ? 'They answered' : 'We told the school') : 'Settled'} back="/pay" />}
      footer={
        open ? (
          <>
            {failed && <Problem>{failed}</Problem>}
            {waits && <Button label="Did you get it?" disabled={!!doing} onPress={() => router.push({ pathname: '/pay/got/[batch]', params: { batch: waits.batch } })} />}
            <Button kind={waits ? 'secondary' : 'primary'} label="It is fixed" busyLabel="Saving" busy={doing === 'fixed'} onPress={fixed} />
            {chat && !waits && <Button kind="secondary" label="Message the school" disabled={!!doing} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: day.match_id! } })} />}
          </>
        ) : (
          <>
            <Button label="Done" onPress={() => router.dismissTo('/pay')} />
            {!day.gone && !day.checking && <TextLink label="Something else is wrong" onPress={onAgain} />}
          </>
        )
      }>
      <Text type="lead" color="muted">
        {about(day)}
      </Text>
      <Track steps={steps} />
      <Card style={styles.sides}>
        <View accessible>
          <Text type="note">You said</Text>
          <Text type="strong">{mine.title}</Text>
          {!!mine.words && <Text type="lead">{`“${mine.words}”`}</Text>}
        </View>
        {answer && (
          <View accessible accessibilityLiveRegion="polite" style={styles.line}>
            <Text type="note">{day.name}</Text>
            <Text type="strong">{ANSWERS[answer]}</Text>
            {!!problem.school_words && <Text type="lead">{`“${problem.school_words}”`}</Text>}
          </View>
        )}
        {!open && (
          <View accessible style={styles.line}>
            <Text type="note">How it ended</Text>
            <Text type="strong">{endedLine(problem)}</Text>
            <Text type="body" color="muted">
              {workedWords(day)}
            </Text>
          </View>
        )}
      </Card>
      {open && <Note icon="shield">{"Can't agree? Our team sees this and helps."}</Note>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 14 },
  says: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  rest: { paddingTop: 10 },
  sides: { gap: 12 },
  line: { paddingTop: 11, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
});
