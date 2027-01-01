import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bud } from '@/components/art/bud';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { AlertsCard } from '@/components/day/alerts-card';
import { TimeLeft } from '@/components/day/time-left';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, Radius } from '@/constants/theme';
import { onBench } from '@/lib/bench';
import { useDays, useDaysNow } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { canAnswerMark, placeInRow, starWords, subPhase } from '@/lib/on-shift';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { useReviewNews } from '@/lib/use-review-news';
import {
  askTitle, dateWords, dayLine, daysWords, dayWords, hoursWords, inGroups, isOver, needsAnswer, needsSchool, needsSub, openDays, payWords, shortParts, spokenDay, subLine, teacherLine, timeLeft, todayAt, type Ask, type SchoolDay,
  type SubDay,
} from '@/lib/shifts';

/** Every day a teacher is out, or a school asks for: what needs an answer first. */
export default function Days() {
  const { account } = useSession();
  const { schoolDays, subDays, loadError, refresh } = useDays();
  const insets = useSafeAreaInsets();
  const [pulling, setPulling] = useState(false);
  const school = account?.profile.role === 'school';
  const loaded = school ? schoolDays : subDays;

  async function pull() {
    setPulling(true);
    try {
      await refresh();
    } catch (error) {
      report(error, 'looking for new days');
    } finally {
      setPulling(false);
    }
  }

  return (
    <Screen
      gap={12}
      topInset={false}
      header={
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Text type="title" style={styles.title}>
            Days
          </Text>
        </View>
      }
      refreshControl={<RefreshControl refreshing={pulling} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} />}>
      {!!loadError && (
        <>
          <Problem>{explainBriefly(loadError)}</Problem>
          {!loaded && <Button kind="secondary" label="Try again" busy={pulling} onPress={pull} />}
        </>
      )}
      {!loaded && !loadError && (
        <View accessible accessibilityLabel="Loading" style={styles.loading}>
          <EmptyResult opacity={0.8} />
          <EmptyResult opacity={0.4} />
        </View>
      )}
      {loaded && (school ? <SchoolList /> : <SubList />)}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text type="note" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** More than this is history. */
const PAST = 10;

function SchoolList() {
  const { schoolDays, closed } = useDays();
  const { matches } = useMatches();
  const now = useDaysNow();
  const { yours, asking, ready, over } = inGroups(schoolDays ?? [], now);
  const bench = onBench(matches ?? []);
  const rows = (days: readonly SchoolDay[]) => days.map((day) => <SchoolRow key={day.id} day={day} now={now} place={bench.findIndex(({ id }) => id === day.match_id)} />);
  const none = yours.length + asking.length + ready.length === 0;
  if (matches && bench.length === 0 && schoolDays?.length === 0) {
    return (
      <Empty title="Build your bench first" line="Once a sub is on it, a sick day is a few taps.">
        <Button label="Find subs" style={styles.wide} onPress={() => router.navigate('/find')} />
      </Empty>
    );
  }
  return (
    <>
      <View style={styles.start}>
        <Button label="A teacher is out" onPress={() => router.push('/day/out')} />
        <TextLink label="School is closed" onPress={() => router.push('/day/closed')} />
      </View>
      <AlertsCard school />
      <ReviewNews school />
      {yours.length > 0 && <Section title="Needs you">{rows(yours)}</Section>}
      {asking.length > 0 && <Section title="Asking now">{rows(asking)}</Section>}
      {ready.length > 0 && <Section title="Coming up">{rows(ready)}</Section>}
      {closed.length > 0 && (
        <Section title="Closed">
          {[...closed].sort().map((day) => (
            <DayRow key={day} day={day} title="We are closed" line="We ask nobody that day" when="Open again?" tone="plain" to="/day/closed" />
          ))}
        </Section>
      )}
      {none && closed.length === 0 && <Empty title="Everyone is in" line="Nobody is out in the coming days." />}
      {over.length > 0 && <Section title="Before">{rows(over.slice(0, PAST))}</Section>}
    </>
  );
}

function SubList() {
  const { asks, subDays, marks, done, rating, reviews } = useDays();
  const fresh = (reviews ?? []).filter((review) => review.new).length;
  const count = reviews?.length ?? 0;
  const starsNow = fresh > 0 ? `${fresh} new ${fresh === 1 ? 'review' : 'reviews'}` : rating ? starWords(rating) : count > 0 ? `${count} ${count === 1 ? 'review' : 'reviews'}` : null;
  const now = useDaysNow();
  const waiting = (asks ?? []).filter(needsAnswer).sort((a, b) => a.answer_by.localeCompare(b.answer_by));
  const booked = (subDays ?? []).filter((day) => day.status === 'booked').sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const mine = booked.filter((day) => needsSub(day, now));
  const coming = booked.filter((day) => !mine.includes(day) && !['done', 'forgot'].includes(subPhase(day, now)));
  const over = booked.filter((day) => !mine.includes(day) && !coming.includes(day)).reverse();
  // Their side of a day, while it is still open.
  const open = marks.filter((mark) => canAnswerMark(mark, now));
  return (
    <>
      <AlertsCard school={false} />
      <ReviewNews school={false} />
      {waiting.length > 0 && (
        <Section title={waiting.length === 1 ? 'Needs an answer' : `${waiting.length} need an answer`}>
          {waiting.map((ask) => (
            <AskCard key={ask.id} ask={ask} now={now} />
          ))}
        </Section>
      )}
      {mine.length + open.length > 0 && (
        <Section title="Needs you">
          {open.map((mark) => (
            <DayRow key={mark.id} day={mark.day} title={mark.school} line={mark.kind === 'no_show' ? 'Says you did not come' : 'Says you cancelled late'} when={`${timeLeft(mark.answer_by!, now)} to answer`} tone="needs" to={{ pathname: '/day/mark/[id]', params: { id: mark.id } }} />
          ))}
          {mine.map((day) => (
            <SubRow key={day.id} day={day} now={now} />
          ))}
        </Section>
      )}
      {coming.length > 0 && (
        <Section title="Booked">
          {coming.map((day) => (
            <SubRow key={day.id} day={day} now={now} />
          ))}
        </Section>
      )}
      {waiting.length + coming.length + mine.length + open.length === 0 && (
        <Empty title="No days yet" line="When a school on your benches needs you, it shows up here.">
          <Button kind="secondary" label="Change my days off" style={styles.wide} onPress={() => router.push('/profile/days')} />
        </Empty>
      )}
      {over.length + count > 0 && (
        <Section title="Before">
          {done > 0 && (
            <SlimCallout
              icon="leaf"
              end={starsNow}
              spoken={[`You worked ${done} ${done === 1 ? 'day' : 'days'}.`, rating && `${rating.stars} stars from ${rating.count} reviews.`, fresh > 0 && `${starsNow}.`, count > 0 && 'Opens your reviews.'].filter(Boolean).join(' ')}
              onPress={count > 0 ? () => router.push('/reviews') : undefined}>
              {done === 1 ? '1 day worked' : `${done} days worked`}
            </SlimCallout>
          )}
          {over.slice(0, PAST).map((day) => (
            <SubRow key={day.id} day={day} now={now} />
          ))}
        </Section>
      )}
    </>
  );
}

/** Our team decided about a review, and they did not read it yet. */
function ReviewNews({ school }: { school: boolean }) {
  const news = useReviewNews();
  if (news.length === 0) return null;
  return (
    <Section title="News from our team">
      {news.map((review) => (
        <DayRow key={review.id} day={review.day} title={review.who} line={school ? 'We took one review off' : 'We looked at your review'} when="See what we found" tone={school ? 'plain' : 'needs'} to={{ pathname: '/reviews/[id]', params: { id: review.id } }} />
      ))}
    </Section>
  );
}

function Empty({ title, line, children }: { title: string; line: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Sprout width={80} height={80} />
      <Text type="title" style={styles.center}>
        {title}
      </Text>
      <Text type="lead" color="muted" style={styles.center}>
        {line}
      </Text>
      {children}
    </View>
  );
}

function SchoolRow({ day, now, place }: { day: SchoolDay; now: number; place: number }) {
  const over = day.status === 'cancelled' || isOver(day, now);
  const { art: Flower } = flowerOf(place);
  return (
    <DayRow
      day={day.day}
      title={teacherLine(day)}
      line={dayLine(day, now)}
      when={day.day === todayAt(now, day.offset) ? `Today, ${hoursWords(day)}` : hoursWords(day)}
      tone={needsSchool(day, now) ? 'needs' : over ? 'over' : day.status === 'booked' ? 'booked' : 'plain'}
      mark={day.status === 'booked' ? <Flower width={34} height={34} /> : day.status === 'asking' && !over ? <Bud tip="#FFC933" shade="#F2A81D" width={24} height={29} /> : undefined}
      to={{ pathname: '/day/[id]', params: { id: day.id } }}
    />
  );
}

function SubRow({ day, now }: { day: SubDay; now: number }) {
  const { subDays, done } = useDays();
  const { art: Flower } = flowerOf(placeInRow(subDays ?? [], done, day.id) ?? 0);
  const phase = subPhase(day, now);
  const needs = needsSub(day, now);
  const over = phase === 'done' || phase === 'forgot';
  const today = day.day === todayAt(now, day.offset);
  return (
    <DayRow
      day={day.day}
      title={day.school}
      line={subLine(day, now)}
      when={[today && 'Today', hoursWords(day)].filter(Boolean).join(', ')}
      tone={needs ? 'needs' : over ? 'over' : 'booked'}
      mark={<Flower width={34} height={34} />}
      to={{ pathname: '/day/[id]', params: { id: day.id } }}
    />
  );
}

type DayRowProps = { day: string; title: string; line: string; when: string; tone: 'needs' | 'booked' | 'plain' | 'over'; mark?: ReactNode; to: Href };

/** The date on a leaf of the calendar, and what happens then. */
function DayRow({ day, title, line, when, tone, mark, to }: DayRowProps) {
  const { weekday, number } = shortParts(day);
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.push(to)}
      accessibilityRole="button"
      accessibilityLabel={`${spokenDay(day)}. ${title}. ${line}. ${when}`}
      style={({ pressed }) => [styles.row, tone === 'needs' && styles.needs, tone === 'over' && styles.over, pressed ? styles.down : tone !== 'over' && { boxShadow: `0 3px 0 ${tone === 'needs' ? Colors.sunSoftEdge : Colors.lineShade}` }]}>
      <View style={[styles.date, tone === 'booked' && styles.gold, tone === 'over' && styles.pale]}>
        <Text type="smallHeavy" color={tone === 'booked' ? 'waitInk' : 'muted'} maxFontSizeMultiplier={1.2}>
          {weekday}
        </Text>
        <Text type="big" color={tone === 'over' ? 'muted' : tone === 'booked' ? 'waitInk' : 'ink'} style={styles.number} maxFontSizeMultiplier={1.2}>
          {number}
        </Text>
      </View>
      <View style={styles.fill}>
        <Text type="strong" numberOfLines={2}>
          {title}
        </Text>
        <Text type={tone === 'needs' ? 'bodyBold' : 'body'} style={tone === 'needs' && { color: Colors.waitInk }}>
          {line}
        </Text>
        <Text type="small">{when}</Text>
      </View>
      {mark ?? <Icon name="forward" size={18} color={Colors.field} />}
    </Pressable>
  );
}

/** A request with everything on it that decides. The answer is one tap further, on its own page. */
function AskCard({ ask, now }: { ask: Ask; now: number }) {
  const days = openDays(ask);
  const today = todayAt(now, ask.offset);
  const when = days.length === 1 ? `${dayWords(days[0].day, today)}, ${hoursWords(days[0])}` : `${daysWords(days.map(({ day }) => day), today)}`;
  const line = [ask.miles !== null && `${ask.miles} mi`, payWords(ask.rate, days)].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => router.push({ pathname: '/day/ask/[id]', params: { id: ask.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${askTitle(ask, now)} ${ask.school}. ${days.map(({ day }) => dateWords(day)).join(', ')}. ${line}`}
      accessibilityHint="Opens it so you can say yes or pass"
      style={({ pressed }) => [styles.ask, pressed ? styles.down : { boxShadow: `0 3px 0 ${Colors.mintEdge}` }]}>
      <View style={styles.askTop}>
        <Text type="big" style={styles.fill}>
          {ask.school}
        </Text>
        <TimeLeft until={ask.answer_by} now={now} />
      </View>
      <View style={styles.askLine}>
        <View style={styles.fill}>
          <Text type="lead">{when}</Text>
          <Text type="strong">{line}</Text>
        </View>
        <Icon name="forward" size={20} color={Colors.leaf} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  header: { paddingHorizontal: Gutter, paddingBottom: 12 },
  title: { fontSize: 30, lineHeight: 38 },
  loading: { gap: 11 },
  start: { gap: 2 },
  section: { gap: 10, paddingTop: 6 },
  wide: { alignSelf: 'stretch', marginTop: 6 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 34, paddingHorizontal: 10 },
  row: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, paddingLeft: 11, paddingRight: 14, borderWidth: 1.5, borderColor: Colors.line, borderRadius: Radius.card, backgroundColor: Colors.white },
  needs: { borderColor: Colors.sunSoftEdge, backgroundColor: Colors.sunSoft },
  over: { backgroundColor: 'transparent' },
  down: { transform: [{ translateY: 2 }] },
  date: { width: 52, minHeight: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: Colors.idle },
  gold: { backgroundColor: Colors.sun },
  pale: { backgroundColor: 'transparent' },
  number: { lineHeight: 26, paddingTop: 3 },
  ask: { gap: 5, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1.5, borderColor: Colors.mintEdge, borderRadius: Radius.card, backgroundColor: Colors.mint },
  askTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  askLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
