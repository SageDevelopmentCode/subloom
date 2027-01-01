import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { flowerOf } from '@/components/bench/flowers';
import { Actions, directions, type Action } from '@/components/day/actions';
import { Facts, type Fact } from '@/components/day/facts';
import { GoingCard, GoingFooter } from '@/components/day/leaving-card';
import { ReviewCard } from '@/components/day/review-card';
import { toChat, useSchool } from '@/components/day/use-school';
import { WeekStrip } from '@/components/day/week-strip';
import { DayPayRow, usePayOf } from '@/components/pay/day-pay-row';
import { ReviewFoot } from '@/components/reviews/review-foot';
import { ReportLink, toReport } from '@/components/safety/report-link';
import { Button, TextLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { useDayAction, useDays, useDaysNow } from '@/lib/days';
import { fetchDayPlan, saySure } from '@/lib/days-api';
import { explainBriefly } from '@/lib/errors';
import { offWords } from '@/lib/gone-wrong';
import { haptics } from '@/lib/haptics';
import { placeInRow, settled, shortTime, spanWords, subPhase, timeOf } from '@/lib/on-shift';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { dayInside, dayWords, hoursWords, payWords, sumWords, timeWords, todayAt, type DayPlan, type SubDay } from '@/lib/shifts';
import { soft } from '@/lib/soft';

const HOUR = 60 * 60 * 1000;

/** A day they said yes to, from the yes until the hours are settled. */
export function SubDayPage({ day }: { day: SubDay }) {
  const now = useDaysNow();
  const phase = subPhase(day, now);
  const { unsent } = useDays();
  const waiting = unsent.includes(day.id);
  const open = phase === 'before' || phase === 'soon' || phase === 'on';
  // Read again once the server knows they are in, as that is when the kids' details open. Until then the plan they had stays.
  const plan = useDayPlan(day.id, !open ? null : phase === 'on' && !waiting ? 'in' : 'before');
  if (phase === 'off') return <Off day={day} now={now} />;
  if (phase === 'on') return <OnShift day={day} now={now} waiting={waiting} {...plan} />;
  if (phase === 'done' || phase === 'forgot') return <After day={day} now={now} forgot={phase === 'forgot'} />;
  return <Before day={day} now={now} soon={phase === 'soon'} {...plan} />;
}

type PageProps = { day: SubDay; now: number };
type PlanProps = { plan: DayPlan | null; problem: string | null; again: () => void };

function Off({ day, now }: PageProps) {
  const { hasChat } = useSchool(day);
  const owed = usePayOf(day.id, 'short_notice');
  const when = dayInside(day.day, todayAt(now, day.offset));
  return (
    <Screen gap={14} header={<PlainHeader title={day.school_paused ? 'This day is off' : 'Not needed any more'} back="/days" />}>
      <Text type="lead">
        {day.school_paused
          ? `${day.school} is paused on Subloom for now, so you do not go in ${when}. We can't share why. This never counts against you.`
          : `${offWords(day)} You do not go in ${when}. This never counts against you.`}
      </Text>
      {owed ? <DayPayRow pay={owed} /> : day.cancel?.short && !day.school_paused && <Note icon="cash">They did not add pay for the short notice.</Note>}
      {hasChat && !day.school_paused && <Button kind="secondary" label="Message them" onPress={() => toChat(day)} />}
      {day.school_paused && <TextLink icon="chat" label="Tell us something" onPress={() => toReport(day.match_id, day.id)} />}
    </Screen>
  );
}

// Before -----------------------------------------------------------------------------------------------

/** When to be there, how to get in, and what the class does. */
function Before({ day, now, soon, plan, problem, again }: PageProps & PlanProps & { soon: boolean }) {
  const { account } = useSession();
  const { subDays } = useDays();
  const { address, person, message, ring } = useSchool(day);
  const today = todayAt(now, day.offset);
  const late = !!day.times?.on_way && day.times.on_way !== 'almost';

  const actions: Action[] = [...(address ? [{ icon: 'pin', label: 'Directions', onPress: () => directions(address) } as const] : []), ...message, ...ring];
  const facts: Fact[] = [
    { icon: 'clock', tint: 0, title: `Be there by ${hoursWords(day).split(' ')[0]}`, line: plan?.arrive ?? (person ? `Ask for ${person}` : null) },
    ...(address ? [{ icon: 'pin', tint: 2, title: address } as const] : []),
    ...(plan ? [{ icon: 'school', tint: 3, title: [plan.room, plan.teacher].filter(Boolean).join(' · '), line: 'You are in for them' } as const] : []),
  ];

  return (
    <Screen
      gap={14}
      header={<PlainHeader title={soon ? 'Ready to start?' : 'You are booked'} back="/days" />}
      footer={soon ? <ClockIn day={day} /> : <BeforeFooter day={day} now={now} today={today} />}>
      <WeekStrip day={day} booked={(subDays ?? []).filter(({ status }) => status === 'booked')} userId={account?.profile.id ?? ''} />
      <Card style={styles.hero}>
        <View accessible>
          <Text type="big">{day.school}</Text>
          <Text type="lead">{`${dayWords(day.day, today)}, ${hoursWords(day)}`}</Text>
          <Text type="body" color="muted">{`${payWords(day.rate, [day])} for the day, ${sumWords(day.rate, [day])}`}</Text>
        </View>
        {actions.length > 0 && <Actions actions={actions} />}
      </Card>
      {day.times?.on_way && <Note icon={late ? 'clock' : 'check'}>{late ? `They know: about ${shortTime(day.times.due_at, day.offset)}` : 'They know you are almost there'}</Note>}
      <Facts facts={facts} />
      <PlanProblem problem={problem} again={again} />
      {plan && <PlanCard plan={plan} />}
      <ReportLink match={day.match_id} shift={day.id} />
    </Screen>
  );
}

/** Until clocking in opens: a yes for tomorrow, being late, or not coming at all. */
function BeforeFooter({ day, now, today }: PageProps & { today: string }) {
  const { doing, problem, run } = useDayAction();
  const tomorrow = dayWords(day.day, today) === 'Tomorrow';
  const close = Date.parse(day.starts_at) - now < 2 * HOUR;
  const cannot = () => router.push({ pathname: '/day/[id]/cannot', params: { id: day.id } });
  async function sure() {
    if (await run('sure', 'confirming a day', () => saySure(day.id))) haptics.success();
  }
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      {tomorrow && !day.times?.sure_at && <Button label="I will be there" busyLabel="Telling them" busy={doing === 'sure'} onPress={sure} />}
      {tomorrow && day.times?.sure_at && <Note icon="check">They know you will be there</Note>}
      {close && <Button kind="secondary" label="Running late?" onPress={() => router.push({ pathname: '/day/[id]/late', params: { id: day.id } })} />}
      <Button kind="secondary" danger label="I can't make it" onPress={cannot} />
    </>
  );
}

function ClockIn({ day }: { day: SubDay }) {
  const { tap, skew } = useDays();
  const [problem, setProblem] = useState<string | null>(null);
  async function clockIn() {
    setProblem(null);
    haptics.success();
    try {
      await tap({ shift: day.id, in_at: new Date(Date.now() + skew).toISOString() });
    } catch (error) {
      report(error, 'clocking in');
      haptics.error();
      setProblem(explainBriefly(error));
    }
  }
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      <Button label="Clock in" hint="Tells the school you are there" onPress={clockIn} />
      <TextLink label="Running late, or can't come?" onPress={() => router.push({ pathname: '/day/[id]/late', params: { id: day.id } })} />
    </>
  );
}

// On shift ----------------------------------------------------------------------------------------------

/** With the class: who has an allergy, who picks up, and what comes next. */
function OnShift({ day, now, waiting, plan, problem, again }: PageProps & PlanProps & { waiting: boolean }) {
  const { message, ring, phone } = useSchool(day);
  const leaving = !!day.times?.leaving;
  const clockOut = () => router.push({ pathname: '/day/[id]/clock-out', params: { id: day.id } });
  const since = shortTime(day.times!.in_at!, day.offset);
  const until = shortTime(day.ends_at, day.offset);
  const { allergies, pickup } = plan?.kids ?? {};
  const kids: Fact[] = [
    ...(allergies ? [{ icon: 'alert', tint: 1, title: 'Allergies', line: allergies } as const] : []),
    ...(pickup ? [{ icon: 'person', tint: 4, title: 'Who picks up', line: pickup } as const] : []),
    ...(plan?.emergency ? [{ icon: 'phone', tint: 2, title: 'In an emergency', line: plan.emergency } as const] : []),
  ];
  return (
    <Screen
      gap={14}
      header={<PlainHeader title={plan?.room ?? 'Your class'} back="/days" />}
      footer={
        leaving ? (
          <GoingFooter day={day} phone={phone} onClockOut={clockOut} />
        ) : (
          <>
            <Button label="Clock out" onPress={clockOut} />
            {!day.stop && now < Date.parse(day.ends_at) && <TextLink label="I need to leave early" onPress={() => router.push({ pathname: '/day/[id]/leave', params: { id: day.id } })} />}
          </>
        )
      }>
      {leaving && <GoingCard day={day} />}
      {day.stop && !leaving && (
        <Card style={styles.stop} accessible accessibilityLiveRegion="polite">
          <Text type="big">Stay with the kids for now</Text>
          <Text type="lead">{`${day.school} knows you have to stop today. Clock out once someone takes over. Your hours are saved, and you get paid for them.`}</Text>
        </Card>
      )}
      <Animated.View entering={soft(FadeInDown.duration(260))}>
        <Card style={styles.hero}>
          <View style={styles.top} accessible accessibilityLiveRegion="polite">
            <View style={styles.tick}>
              <Icon name="check" size={24} strokeWidth={3.4} color={Colors.white} />
            </View>
            <View style={styles.fill}>
              <Text type="big">{`You are in since ${since}`}</Text>
              <Text type="lead">{waiting ? 'Saved here. We send it once you are online.' : `${day.school}, until ${until}`}</Text>
            </View>
          </View>
          <Actions actions={[...message, ...ring, { icon: 'flag', label: 'Report', spoken: 'Report a safety concern', onPress: () => toReport(day.match_id, day.id) }]} />
        </Card>
      </Animated.View>
      <PlanProblem problem={waiting ? null : problem} again={again} />
      {plan?.has_kids && !plan.kids && <Note icon="lock">Allergies and pickup open once you are online. Ask the school for now.</Note>}
      {waiting && !plan && <Note icon="lock">The day plan opens once you are online. Ask the school for now.</Note>}
      {kids.length > 0 && (
        <Section title="Kids to know">
          <Facts facts={kids} />
        </Section>
      )}
      {plan && <PlanCard plan={{ ...plan, emergency: null, has_kids: false }} at={timeOf(new Date(now).toISOString(), day.offset)} />}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Animated.View entering={soft(FadeIn.duration(220))} style={styles.section}>
      <Text type="note" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </Animated.View>
  );
}

// Afterward --------------------------------------------------------------------------------------------

/** The hours, what is left to do, and what they wrote about each other. */
function After({ day, now, forgot }: PageProps & { forgot: boolean }) {
  const { marks, unsent, subDays, done } = useDays();
  const { art: Flower } = flowerOf(placeInRow(subDays ?? [], done, day.id) ?? 0);
  const owed = usePayOf(day.id);
  const { times, offset } = day;
  const today = todayAt(now, offset);
  const final = settled(times);
  const mark = marks.find(({ shift_id }) => shift_id === day.id);
  const missed = times?.state === 'missed';
  const worked = final ?? (times?.in_at && times.out_at ? { from: times.in_at, to: times.out_at } : null);
  const paid = final ? { starts_at: final.from, ends_at: final.to } : day;
  const pay = payWords(day.rate, [paid]);
  const to = (page: 'clock-out' | 'hours' | 'review') => () => router.push({ pathname: `/day/[id]/${page}`, params: { id: day.id } });

  const changed = times?.state === 'changed';
  const footer = forgot ? (
    <Button label="Add my times" onPress={to('clock-out')} />
  ) : changed ? (
    <Button label="Check the hours" onPress={to('hours')} />
  ) : missed && mark ? (
    <Button label={mark.answer ? 'See what you said' : 'Give your side'} onPress={() => router.push({ pathname: '/day/mark/[id]', params: { id: mark.id } })} />
  ) : day.can_review && !day.review && !unsent.includes(day.id) ? (
    <Button label="How was the school?" onPress={to('review')} />
  ) : undefined;

  const status: Fact = missed
    ? { icon: 'alert', tint: 1, title: `${day.school} says you did not come`, line: 'Nothing shows on your profile' }
    : forgot
      ? { icon: 'clock', tint: 1, title: times?.in_at ? 'You did not clock out' : 'You did not clock in', line: 'Tell us when you were there' }
      : changed
        ? { icon: 'clock', tint: 1, title: `${day.school} says ${spanWords({ from: times.said_in!, to: times.said_out! }, offset)}`, line: 'Is that right?' }
        : times?.state === 'answered'
          ? { icon: 'clock', tint: 2, title: `${day.school} is looking again`, line: 'We tell you when it is settled' }
          : times?.state === 'disputed'
            ? { icon: 'shield', tint: 2, title: 'Our team is looking at both sides', line: 'We tell you when it is settled' }
            : final
              ? { icon: 'check', tint: 4, title: 'Hours confirmed', line: sumWords(day.rate, [paid]) }
              : { icon: 'clock', tint: 2, title: unsent.includes(day.id) ? 'Saved on this phone' : 'The school checks your hours', line: unsent.includes(day.id) ? 'We send it once you are online' : 'After 2 days they count as they are' };

  return (
    <Screen gap={14} header={<PlainHeader title={dayWords(day.day, today)} back="/days" />} footer={footer}>
      <Card style={[styles.hero, (missed || forgot) && styles.quiet]}>
        <View style={styles.top} accessible>
          {!missed && !forgot && (
            <View style={styles.face}>
              <Flower width={50} height={50} />
            </View>
          )}
          <View style={styles.fill}>
            <Text type="big">{day.school}</Text>
            <Text type="lead">{worked ? spanWords(worked, offset) : `Booked ${hoursWords(day)}`}</Text>
            {!missed && !owed && <Text type="body" color="muted">{worked && !final ? `Booked for ${pay}` : `${pay} for the day`}</Text>}
          </View>
        </View>
      </Card>
      <Facts facts={[status]} />
      {owed && <DayPayRow pay={owed} />}
      <ReviewCard mine={day.review} theirs={day.their_review} who={day.school} />
      <ReviewFoot id={day.id} />
      <ReportLink match={day.match_id} shift={day.id} />
    </Screen>
  );
}

// The plan ---------------------------------------------------------------------------------------------

/** Read each time it opens or `turn` changes, so it is never an old one, and nothing of it stays on the phone. */
function useDayPlan(shift: string, turn: string | null): PlanProps {
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!turn) return;
    let current = true;
    fetchDayPlan(shift)
      .then((found) => {
        if (!current) return;
        setPlan(found);
        setProblem(null);
      })
      .catch((error) => {
        report(error, 'opening a day plan');
        if (current) setProblem(explainBriefly(error));
      });
    return () => {
      current = false;
    };
  }, [shift, turn, tries]);
  // Someone alone with a class should not have to think of trying again.
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setTries((n) => n + 1), 10_000);
    return () => clearTimeout(timer);
  }, [problem, tries]);
  return { plan, problem, again: () => setTries((n) => n + 1) };
}

function PlanProblem({ problem, again }: { problem: string | null; again: () => void }) {
  if (!problem) return null;
  return (
    <>
      <Problem>{`We could not load the day plan. ${problem}`}</Problem>
      <Button kind="secondary" label="Try again" onPress={again} />
    </>
  );
}

/** `at` is the time at the school, once they are there. What is going on now stands out. */
function PlanCard({ plan: { steps, places, emergency, has_kids: hasKids }, at: clock }: { plan: DayPlan; at?: string }) {
  if (steps.length === 0 && !places && !emergency) return clock ? null : <Note icon="listing">No day plan yet. The school can still add one.</Note>;
  const going = clock ? steps.findLastIndex(({ at }) => at <= clock) : -1;
  return (
    <Animated.View entering={soft(FadeIn.duration(220))} style={styles.plan}>
      {steps.length > 0 && (
        <Card style={styles.steps}>
          <Text type="strong" accessibilityRole="header" style={styles.stepsTitle}>
            {clock ? 'Today' : 'The day'}
          </Text>
          {steps.map(({ at, what }, i) => (
            <View key={`${at}${i}`} style={[styles.step, i === going && styles.now]} accessible accessibilityLabel={`${i === going ? 'Now. ' : ''}${timeWords(at)}. ${what}`}>
              <Text type="label" color="leaf" style={styles.at} maxFontSizeMultiplier={1.4}>
                {timeWords(at, true)}
              </Text>
              <Text type={i === going ? 'strong' : 'lead'} color={i < going ? 'muted' : 'ink'} style={styles.fill}>
                {what}
              </Text>
            </View>
          ))}
        </Card>
      )}
      {(places || emergency || hasKids) && (
        <Facts
          facts={[
            ...(places ? [{ icon: 'key', tint: 0, title: 'Where things are', line: places } as const] : []),
            ...(emergency ? [{ icon: 'alert', tint: 1, title: 'In an emergency', line: emergency } as const] : []),
            ...(hasKids ? [{ icon: 'lock', tint: 2, title: 'Allergies and pickup', line: 'They open when you clock in' } as const] : []),
          ]}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hero: { gap: 12, borderColor: Colors.mintEdge, backgroundColor: Colors.selected, boxShadow: `0 3px 0 ${Colors.mintEdge}` },
  stop: { gap: 3, borderColor: Colors.gold, backgroundColor: Colors.sun, boxShadow: `0 3px 0 ${Colors.sunEdge}` },
  quiet: { borderColor: Colors.line, backgroundColor: Colors.white, boxShadow: `0 3px 0 ${Colors.lineShade}` },
  top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  tick: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: Colors.leaf },
  face: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center', borderRadius: 31, backgroundColor: Colors.white },
  section: { gap: 8 },
  plan: { gap: 14 },
  steps: { gap: 3 },
  stepsTitle: { paddingBottom: 4 },
  step: { flexDirection: 'row', gap: 12, marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.tile - 8 },
  now: { backgroundColor: Colors.sun },
  at: { minWidth: 44, textAlign: 'right', paddingTop: 1 },
});
