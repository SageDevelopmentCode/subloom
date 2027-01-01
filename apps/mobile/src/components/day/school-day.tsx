import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';

import { flowerOf } from '@/components/bench/flowers';
import { Actions, call, type Action } from '@/components/day/actions';
import { AddPay } from '@/components/day/add-pay';
import { BudRow } from '@/components/day/bud-row';
import { CheckCard } from '@/components/day/check-card';
import { ConfirmSheet } from '@/components/day/confirm-sheet';
import { Facts, type Fact } from '@/components/day/facts';
import { LostCard } from '@/components/day/lost-card';
import { LeavingCard, TakeOver } from '@/components/day/leaving-card';
import { ReviewCard } from '@/components/day/review-card';
import { canPay, DayPayRow, usePayOf } from '@/components/pay/day-pay-row';
import { TimeLeft } from '@/components/day/time-left';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { ReviewFoot } from '@/components/reviews/review-foot';
import { ReportLink, toReport } from '@/components/safety/report-link';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceRows } from '@/components/ui/choices';
import { Icon } from '@/components/ui/icon';
import { Note, Problem, SlimCallout } from '@/components/ui/notice';
import { RateStepper } from '@/components/ui/rate-stepper';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { callOrder, onBench } from '@/lib/bench';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { askAgain, cancelDay, countMark, seeDay, subIsHere, subNotHere, takePlanB } from '@/lib/days-api';
import { cancelledWords } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { profileOf } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { seenMoments } from '@/lib/moments-seen';
import { claimed, comingWords, markWords, schoolPhase, settled, shortTime, spanWords, toCount, type SchoolPhase } from '@/lib/on-shift';
import { RATE_MAX } from '@/lib/rate';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import {
  askingWords, byWords, canAskAgain, coveredIsNew, dayInside, daysWith, daysWords, dayWords, familiesMessage, hoursWords, isOver, mustTakeOver, needsTakeOver, payWords, PLAN_B, sumWords, teacherLine, todayAt, weekdayName, type PlanB, type SchoolDay,
} from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { DAYS } from '@/lib/week';

/** A day a teacher is out, wherever it stands. It changes by itself when a sub answers. */
export function SchoolDayPage({ day }: { day: SchoolDay }) {
  const { account } = useSession();
  const now = useDaysNow();
  // The big moment comes first, once. Its sky is here already, so nothing blinks while the picture loads.
  if (coveredIsNew(day, seenMoments(account?.profile.id ?? ''), now)) {
    return (
      <View style={styles.sky}>
        <Redirect href={{ pathname: '/day/[id]/covered', params: { id: day.id } }} />
      </View>
    );
  }
  if (day.status === 'cancelled' || (isOver(day, now) && day.status !== 'booked')) return <Over day={day} now={now} />;
  if (day.status === 'asking') return <Asking day={day} now={now} />;
  if (day.status === 'booked') return <Covered day={day} now={now} />;
  return <Backup day={day} now={now} />;
}

type PageProps = { day: SchoolDay; now: number };

/** Where each sub stands on the bench, which decides their flower. */
function useBench() {
  const { matches } = useMatches();
  const bench = onBench(matches ?? []);
  return {
    placeOf: (id: string) => bench.findIndex((match) => match.id === id),
    phoneOf: (id: string | null) => {
      const match = bench.find((one) => one.id === id);
      return match && profileOf(match)?.phone;
    },
  };
}

/** Who is out and when, in two short lines under the title. `days` when more than this one is asked for. */
function About({ day, now, days = [day.day] }: PageProps & { days?: string[] }) {
  return (
    <View accessible>
      <Text type="strong">{teacherLine(day)}</Text>
      <Text type="lead" color="muted">
        {`${daysWords(days, todayAt(now, day.offset))}, ${hoursWords(day)}`}
      </Text>
    </View>
  );
}

/** For a day nobody said yes to. A booked one has a page of its own, because the sub hears why. */
function Cancel({ day, label = 'Cancel this day', quiet = false }: { day: SchoolDay; label?: string; quiet?: boolean }) {
  const { doing, problem, run } = useDayAction();
  const [asking, setAsking] = useState(false);
  const now = useDaysNow();
  const { schoolDays } = useDays();
  // Asked for together, cancelled one at a time.
  const others = daysWith(schoolDays ?? [], day).filter(({ id }) => id !== day.id).map((one) => one.day);
  const today = todayAt(now, day.offset);
  const line = day.status === 'asking' ? 'We stop asking your bench.' : 'It leaves your list.';
  async function cancel() {
    if (!(await run('cancel', 'cancelling a day', () => cancelDay(day.id)))) return;
    setAsking(false);
    router.dismissTo('/days');
  }
  return (
    <>
      {quiet ? <TextLink label={label} onPress={() => setAsking(true)} /> : <Button kind="secondary" danger label={label} onPress={() => setAsking(true)} />}
      <ConfirmSheet
        open={asking}
        title={others.length > 0 ? `Cancel ${dayWords(day.day, today)}?` : 'Cancel this day?'}
        line={others.length > 0 ? `Only this day. ${daysWords(others, today)} ${others.length > 1 ? 'stay' : 'stays'}.` : line}
        yes="Cancel this day"
        no="Keep it"
        busy={doing === 'cancel'}
        problem={problem}
        onYes={cancel}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** Who was booked and is not coming. A late cancel asks one question, and the rest is a line. */
function Marks({ day }: { day: SchoolDay }) {
  const { doing, problem, run } = useDayAction();
  const now = useDaysNow();
  const mark = toCount(day.marks);
  const rest = day.marks.filter((one) => one !== mark);
  const count = (counts: boolean) => void run(counts ? 'yes' : 'no', 'saying if a late cancel counts', () => countMark(mark!.id, counts));
  return (
    <>
      {mark && (
        <Animated.View entering={soft(FadeInDown.duration(240))} exiting={FadeOut.duration(140)}>
          <Card style={[styles.waiting, styles.late]}>
            <View accessible>
              <Text type="big">{`${mark.name} cannot come`}</Text>
              <Text type="lead">{`Told you ${byWords(mark.made_at, mark.offset, now)}. Count it on their record?`}</Text>
            </View>
            <View style={styles.answers}>
              <Button kind="secondary" label="No, it's fine" style={styles.answer} busy={doing === 'no'} disabled={!!doing} onPress={() => count(false)} />
              <Button kind="secondary" label="Yes, count it" style={styles.answer} busy={doing === 'yes'} disabled={!!doing} onPress={() => count(true)} />
            </View>
            {problem && <Problem>{problem}</Problem>}
            <Text type="small">{`${mark.name} can answer before it counts.`}</Text>
          </Card>
        </Animated.View>
      )}
      {rest.map((one) => (
        <Note key={one.id} icon="flag">
          {markWords(one)}
        </Note>
      ))}
    </>
  );
}

function Asking({ day, now }: PageProps) {
  const { placeOf, phoneOf } = useBench();
  const { loadError, schoolDays } = useDays();
  const { title, line, then, later } = askingWords(day, now);
  const waiting = day.line.filter(({ state }) => state === 'waiting');
  const until = waiting.length === 1 ? waiting[0].answer_by : null;
  const phone = waiting.length === 1 ? phoneOf(waiting[0].match_id) : null;
  const largeText = useLargeText();
  const next = (
    <SlimCallout icon="bell" end={later} spoken={[then, later].filter(Boolean).join('. ')}>
      {then}
    </SlimCallout>
  );
  return (
    <Screen
      gap={14}
      header={<PlainHeader title={day.rest_of ? 'The rest of the day' : 'Asking your bench'} back="/days" />}
      footer={
        <>
          {!!loadError && <Problem>No connection. This may have changed.</Problem>}
          {!largeText && next}
          <Cancel day={day} label={day.rest_of ? 'Stop asking' : undefined} />
        </>
      }>
      <About day={day} now={now} days={daysWith(schoolDays ?? [day], day).map((one) => one.day)} />
      <LostCard day={day} />
      {day.rest_of && <Note icon="person">The sub who is there stays until someone comes.</Note>}
      <Marks day={day} />
      {day.line.length > 0 && <BudRow line={day.line} placeOf={placeOf} />}
      {/* The next name comes in as a new card, so the change is seen. */}
      <Animated.View key={title} entering={soft(FadeInDown.duration(260))} accessibilityLiveRegion="polite">
        <Card style={styles.waiting}>
          <View style={styles.title}>
            <Text type="big" style={styles.grow}>
              {title}
            </Text>
            {until && <TimeLeft until={until} now={now} />}
          </View>
          <Text type="lead" color="muted">
            {line}
          </Text>
          {phone && <Actions actions={[{ icon: 'phone', label: `Call ${firstName(waiting[0].name)}`, onPress: () => call(phone) }]} />}
        </Card>
      </Animated.View>
      {largeText && next}
      {day.split && <Note icon="calendar">Nobody could do every day, so we ask for each one.</Note>}
      {day.offer && <Note icon="heart">{`You offered $${day.offer} an hour.`}</Note>}
    </Screen>
  );
}

const share = (message: string) => void Share.share({ message }).catch((error) => report(error, 'sharing with families'));

/** A yes, from then until both sides said how it was. */
function Covered({ day, now }: PageProps) {
  const { placeOf, phoneOf } = useBench();
  const { matches } = useMatches();
  const phase = schoolPhase(day, now);
  const owed = usePayOf(day.id);
  const { times, offset } = day;
  const name = firstName(day.name ?? 'Your sub');
  const phone = phoneOf(day.match_id) ?? day.phone;
  const { art: Flower } = flowerOf(placeOf(day.match_id ?? ''));
  const today = todayAt(now, offset);
  const chat = matches?.some(({ id, status, unavailable }) => id === day.match_id && status !== 'ended' && !unavailable);
  const message: Action[] = chat ? [{ icon: 'chat', label: 'Message', spoken: `Message ${name}`, onPress: () => router.push({ pathname: '/chat/[id]', params: { id: day.match_id! } }) }] : [];
  const ring: Action[] = phone ? [{ icon: 'phone', label: 'Call', spoken: `Call ${name}`, onPress: () => call(phone) }] : [];
  const missing = phase === 'missing';
  const stops = mustTakeOver(day, now);
  const leaves = needsTakeOver(day, now);
  // Two taps from a classroom, with one hand.
  const tell: Action[] = phase === 'here' && day.match_id ? [{ icon: 'flag', label: 'Report', spoken: 'Report a safety concern', onPress: () => toReport(day.match_id!, day.id) }] : [];
  const before = phase === 'coming' || missing;
  const ahead = before || phase === 'here';
  const final = settled(times);
  const paid = final ? { starts_at: final.from, ends_at: final.to } : day;
  const to = (page: 'hours' | 'review') => () => router.push({ pathname: `/day/[id]/${page}`, params: { id: day.id } });

  const weekday = DAYS.find((one) => one.name === weekdayName(day.day));
  const list = weekday && callOrder(matches ?? [], weekday.value).length > 1 ? `your ${weekday.name} list` : 'your bench';
  const said = day.line.find(({ state }) => state === 'yes');
  const cost = payWords(day.rate ?? 0, [paid]);
  // Until the hours are settled, this is what was booked and not what was worked.
  const going = !!times?.leaving && !final;
  const pay: Fact = going ? { icon: 'heart', tint: 0, title: 'Paid for the hours worked', line: `$${day.rate} an hour` } : { icon: 'heart', tint: 0, title: ahead || final ? `${cost} for the day` : `Booked for ${cost}`, line: sumWords(day.rate ?? 0, [paid]) };
  const facts: Fact[] = missing
    ? missingFacts(day, name)
    : before
      ? [pay, { icon: 'check', tint: 4, title: `${name} said yes`, line: `${upper(byWords(day.booked_at ?? said?.answered_at ?? day.day, offset, now))}, from ${list}` }]
      : [...hoursFacts(day, phase, name), ...(phase === 'missed' || owed ? [] : [pay])];

  const title = {
    coming: `${name} is coming`,
    missing: `${name} is not here yet`,
    here: `${name} is here`,
    missed: `${name} did not come`,
  }[phase as string];
  const coming = phase === 'coming' ? comingWords(times, name, offset, now) : null;

  const footer = leaves ? (
    <TakeOver day={day} />
  ) : missing ? (
    <Missing day={day} name={name} />
  ) : phase === 'coming' ? (
    <>
      {now >= Date.parse(day.starts_at) && <IsHere day={day} name={name} />}
      <Button kind="secondary" danger label="Cancel this day" onPress={() => router.push({ pathname: '/day/[id]/cancel', params: { id: day.id } })} />
    </>
  ) : phase === 'check' || phase === 'answered' ? (
    <Button label={phase === 'check' ? 'Check the hours' : 'See both sides'} onPress={to('hours')} />
  ) : day.can_review && !day.review ? (
    <Button label={`How was ${name}?`} onPress={to('review')} />
  ) : canPay(owed) ? (
    <Button label={`Pay ${name}`} onPress={() => router.push({ pathname: '/pay/mark', params: { day: owed.id } })} />
  ) : undefined;

  return (
    <Screen gap={14} header={<PlainHeader title={leaves ? 'Take over' : ahead ? (missing ? 'Not here yet' : stops ? 'Take over' : 'Covered') : dayWords(day.day, today)} back="/days" />} footer={footer}>
      {stops && <LostCard day={day} />}
      <LeavingCard day={day} now={now} />
      <CheckCard days={[day]} now={now} />
      <Animated.View key={title} entering={soft(FadeIn.duration(240))} accessibilityLiveRegion="polite">
        <Card style={[styles.hero, missing && styles.late, phase === 'missed' && styles.quiet]}>
          <View style={styles.top} accessible>
            <View style={styles.face}>
              <Flower width={54} height={54} />
            </View>
            <View style={styles.fill}>
              <Text type="title">{title ?? (going ? `${name} left early` : `${name} covered it`)}</Text>
              <Text type="lead">{phase === 'here' ? `In at ${shortTime(times!.in_at!, offset)}, until ${shortTime(day.ends_at, offset)}` : `${dayWords(day.day, today)}, ${hoursWords(day)}`}</Text>
              <Text type="body" color="muted">
                {`For ${teacherLine(day)}`}
              </Text>
            </View>
          </View>
          {coming && <Note icon={times?.on_way === 'almost' || (times?.sure_at && !times.on_way) ? 'check' : 'clock'}>{coming}</Note>}
          {message.length + ring.length + tell.length > 0 && <Actions actions={missing ? [...ring, ...message] : [...message, ...ring, ...tell]} />}
        </Card>
      </Animated.View>
      <Marks day={day} />
      {ahead && !missing && !stops && !times?.leaving && (
        <RowGroup>
          <ProfileRow
            first
            name="plan"
            icon="listing"
            tint={day.has_plan ? 4 : 0}
            label="Day plan"
            note={day.has_plan ? `${name} can see it` : `${name} has none yet. Add it`}
            hint="Opens it so you can change it"
            onPress={() => router.push({ pathname: '/day/plan/[id]', params: { id: day.teacher.id } })}
          />
          <ProfileRow name="families" icon="send" tint={2} label="Tell families" note="A short message, ready to send" onPress={() => share(familiesMessage(day, today))} />
        </RowGroup>
      )}
      {times?.note && (
        <Card style={[styles.note, times.went === 'happened' && styles.late]}>
          <Text type="note">{times.went === 'happened' ? 'What happened' : `Note from ${name}`}</Text>
          <Text type="lead" selectable>
            {times.note}
          </Text>
        </Card>
      )}
      <Facts facts={facts} />
      {owed && <DayPayRow pay={owed} />}
      <ReviewCard mine={day.review} theirs={day.their_review} who={name} />
      <ReviewFoot id={day.id} />
      {tell.length === 0 && <ReportLink match={day.match_id} shift={day.id} />}
    </Screen>
  );
}

/** What happened so far, when someone is late without a word. */
function missingFacts({ times, offset }: SchoolDay, name: string): Fact[] {
  return [
    { icon: 'clock', tint: 1, title: `Due at ${shortTime(times!.due_at, offset)}`, line: times!.on_way ? `${name} told you they were on the way` : 'No clock in so far' },
    ...(times!.told_late_at ? [{ icon: 'bell', tint: 2, title: `We asked ${name} at ${shortTime(times!.told_late_at, offset)}`, line: 'No answer yet' } as const] : []),
  ];
}

/** Where the hours stand, once the day is over. */
function hoursFacts({ times, offset, starts_at, ends_at }: SchoolDay, phase: SchoolPhase, name: string): Fact[] {
  if (!times || phase === 'here') return [];
  const span = spanWords(claimed({ status: 'booked', times, starts_at, ends_at }), offset);
  const final = settled(times);
  if (final) return [{ icon: 'check', tint: 4, title: spanWords(final, offset), line: 'Hours confirmed' }];
  if (phase === 'check') return [{ icon: 'clock', tint: 1, title: times.in_at ? span : `${name} did not clock in`, line: 'Are the hours right?' }];
  if (phase === 'changed') return [{ icon: 'clock', tint: 2, title: spanWords({ from: times.said_in!, to: times.said_out! }, offset), line: `${name} has 2 days to answer` }];
  if (phase === 'answered') return [{ icon: 'clock', tint: 1, title: `${name} says ${span}`, line: times.sub_words }];
  if (phase === 'disputed') return [{ icon: 'shield', tint: 2, title: 'Our team is looking at both sides', line: 'We tell you when it is settled' }];
  if (phase === 'unknown') return [{ icon: 'clock', tint: 2, title: 'Hours not confirmed', line: `${name} did not clock in, and nobody said if they came` }];
  return [];
}

function IsHere({ day, name }: { day: SchoolDay; name: string }) {
  const { doing, problem, run } = useDayAction();
  async function here() {
    if (await run('here', 'saying a sub is there', () => subIsHere(day.id))) haptics.success();
  }
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      <Button label={`${name} is here`} busyLabel="One moment" busy={doing === 'here'} onPress={here} />
    </>
  );
}

/** Ten minutes late without a word. Asking someone else is one tap and a yes. */
function Missing({ day, name }: { day: SchoolDay; name: string }) {
  const { doing, problem, run } = useDayAction();
  const [asking, setAsking] = useState(false);
  async function next() {
    if (await run('next', 'finding someone else', () => subNotHere(day.id))) setAsking(false);
  }
  return (
    <>
      <IsHere day={day} name={name} />
      <Button kind="secondary" label="Find someone else" onPress={() => setAsking(true)} />
      <ConfirmSheet
        open={asking}
        title="Find someone else?"
        line={`We ask your bench right away, and tell ${name} not to come. They have 2 days to answer before it counts.`}
        yes="Find someone else"
        no="Keep waiting"
        busy={doing === 'next'}
        problem={problem}
        onYes={next}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

type Choice = PlanB | 'pay';
const CHOICES = [
  { value: 'join', label: 'Join two rooms', icon: 'person' },
  { value: 'teach', label: 'I will teach', icon: 'school' },
  { value: 'call', label: 'Call someone I trust', icon: 'phone' },
  { value: 'pay', label: 'Offer more pay', icon: 'heart' },
] as const;

/** No one is free, or the school already has a plan. */
function Backup({ day, now }: PageProps) {
  const { matches } = useMatches();
  const { doing, problem, run } = useDayAction();
  const { schoolDays } = useDays();
  const today = todayAt(now, day.offset);
  // A backup is for this day. Asking again is for every day of theirs that nobody took.
  const open = daysWith(schoolDays ?? [day], day).map((one) => one.day);
  const top = Math.max(day.offer ?? 0, ...onBench(matches ?? []).map((match) => profileOf(match)?.rate ?? 0), 20);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [rate, setRate] = useState(Math.min(top + 5, RATE_MAX));
  const handled = day.status === 'handled';
  // Someone who can come is asked again. With nobody on the bench there is no one to pay more.
  const someone = day.line.length > 0 || onBench(matches ?? []).length > 0;

  const { id, nobody_at: nobodyAt } = day;
  useEffect(() => {
    // They saw it, so it doesn't have to alert them again.
    if (nobodyAt) seeDay(id).catch((error) => report(error, 'noting that they saw a day'));
  }, [id, nobodyAt]);

  async function use() {
    if (!choice) return;
    const worked =
      choice === 'pay' ? await run('use', 'offering more pay', () => askAgain(day.id, rate)) : await run('use', 'picking a backup plan', () => takePlanB(day.id, choice));
    if (worked) haptics.success();
  }

  if (handled) {
    const plan = PLAN_B.find(({ value }) => value === day.plan_b);
    return (
      <Screen gap={14} header={<PlainHeader title="You have a plan" back="/days" />} footer={<Cancel day={day} label="Remove this day" />}>
        <About day={day} now={now} />
        <Marks day={day} />
        <Facts facts={[{ icon: 'check', tint: 4, title: plan?.done ?? 'You have a plan', line: plan?.value === 'join' ? 'Check your class-size rules first' : null }]} />
        <Button label="Tell families" onPress={() => share(familiesMessage(day, today))} />
        {problem && <Problem>{problem}</Problem>}
        {someone && <TextLink label="Ask my bench again" busyLabel="Asking" busy={doing === 'again'} onPress={() => void run('again', 'asking the bench again', () => askAgain(day.id))} />}
      </Screen>
    );
  }
  return (
    <Screen
      gap={14}
      header={<PlainHeader title="No one is free" back="/days" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {choice === 'join' && (
            <SlimCallout icon="shield" spoken="Check your class-size rules first">
              Check your class-size rules first
            </SlimCallout>
          )}
          {choice === 'pay' && (
            <SlimCallout icon="heart" end={`${payWords(rate, [day])} a day`} spoken={`We ask everyone again for ${daysWords(open, today)} at ${rate} dollars an hour, ${payWords(rate, [day])} a day.`}>
              {open.length > 1 ? `We ask for ${daysWords(open, today)}` : 'We ask again'}
            </SlimCallout>
          )}
          <Button label={choice === 'pay' ? `Ask again at $${rate}` : 'Use this plan'} busyLabel="One moment" busy={doing === 'use'} disabled={!choice} onPress={use} />
        </>
      }>
      <About day={day} now={now} />
      <LostCard day={day} />
      <Marks day={day} />
      <Text type="lead">Everyone was asked. Pick a backup.</Text>
      <ChoiceRows options={someone ? CHOICES : CHOICES.filter(({ value }) => value !== 'pay')} selected={choice} onPress={setChoice} />
      {choice === 'pay' && (
        <Animated.View entering={soft(FadeIn.duration(200))}>
          <RateStepper plain rate={rate} onChange={setRate} />
        </Animated.View>
      )}
      <Cancel day={day} quiet />
    </Screen>
  );
}

function Over({ day, now }: PageProps) {
  const { doing, problem, run } = useDayAction();
  const { closed } = useDays();
  const again = canAskAgain(day, now) && !closed.includes(day.day);
  const owed = usePayOf(day.id, 'short_notice');
  const { matches } = useMatches();
  const chat = day.cancel && matches?.some(({ id, status, unavailable }) => id === day.match_id && status !== 'ended' && !unavailable);
  return (
    <Screen
      gap={14}
      header={<PlainHeader title={day.off_by_team ? 'This day went off' : day.status === 'cancelled' ? 'Cancelled' : 'This day is over'} back="/days" />}
      footer={
        again ? (
          <>
            {problem && <Problem>{problem}</Problem>}
            <Button kind="secondary" label="Ask my bench again" busyLabel="Asking" busy={doing === 'again'} onPress={() => void run('again', 'asking the bench again', () => askAgain(day.id))} />
          </>
        ) : undefined
      }>
      <About day={day} now={now} />
      <View style={styles.row} accessible>
        <Icon name="leaf" size={20} color={Colors.leaf} />
        <Text type="lead" style={styles.fill}>
          {day.off_by_team
            ? `It went off while your school was paused, and we told ${day.name ? firstName(day.name) : 'the sub'}.${again ? ' Ask again if you still need someone.' : ''}`
            : day.status === 'cancelled'
            ? cancelledWords(day, dayInside(day.day, todayAt(now, day.offset)))
            : day.status === 'handled'
              ? `${PLAN_B.find(({ value }) => value === day.plan_b)?.done ?? 'You had another plan'}.`
              : 'Nobody could come that day.'}
        </Text>
      </View>
      {owed && <DayPayRow pay={owed} />}
      <Marks day={day} />
      <View>
        <AddPay day={day} />
        {chat && <TextLink icon="chat" label={`Message ${firstName(day.name ?? 'the sub')}`} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: day.match_id! } })} />}
      </View>
    </Screen>
  );
}

const upper = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const styles = StyleSheet.create({
  sky: { flex: 1, backgroundColor: Colors.sky },
  fill: { flex: 1 },
  waiting: { gap: 6 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  grow: { flexGrow: 1, flexShrink: 1 },
  hero: { gap: 13, borderColor: Colors.mintEdge, backgroundColor: Colors.selected, boxShadow: `0 3px 0 ${Colors.mintEdge}` },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  face: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 34, backgroundColor: Colors.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  late: { borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft, boxShadow: `0 3px 0 ${Colors.sunSoftEdge}` },
  quiet: { borderColor: Colors.line, backgroundColor: Colors.white, boxShadow: `0 3px 0 ${Colors.lineShade}` },
  note: { gap: 3 },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 4 },
  answer: { flexGrow: 1, flexBasis: 130 },
});
