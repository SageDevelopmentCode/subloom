import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { EmptyResult } from '@/components/sub-result';
import { Button, TextLink } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choices';
import { Icon } from '@/components/ui/icon';
import { Problem, SlimCallout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { useDayAction, useDays, useDaysNow, useTeachers } from '@/lib/days';
import { askBench, whoCan } from '@/lib/days-api';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { otherName } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { newId } from '@/lib/new-id';
import { report } from '@/lib/report';
import { dateWords, dayWords, isOver, schoolDays, timeWords, todayAt, whoWords, type Part, type Teacher, type WhoCan } from '@/lib/shifts';
import { soft } from '@/lib/soft';
import { toggle } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

const PARTS = [
  { value: 'day', label: 'All day' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
] as const;

/** Ten school days. Further ahead is for a longer talk. */
const AHEAD = 10;

/** Who is out, when, and for how long. One line says who will be asked, and one button asks. */
export default function TeacherIsOut() {
  const { teacher: added } = useLocalSearchParams<{ teacher?: string }>();
  const { schoolDays: days, closed, offset } = useDays();
  const { teachers, error, refresh: again } = useTeachers();
  const { matches } = useMatches();
  const { doing, problem, run } = useDayAction();
  const now = useDaysNow(60_000);
  const today = todayAt(now, offset);
  const ahead = schoolDays(today, AHEAD);

  const [picked, setPicked] = useState<string[] | null>(null);
  const [when, setWhen] = useState<string>('first');
  const [some, setSome] = useState<string[]>([]);
  const [part, setPart] = useState<Part>('day');
  // The same one until it worked, so trying again never asks twice.
  const request = useRef(newId());

  // With one teacher there is nothing to pick. Someone just added is who they came for.
  const who = (picked ?? (added ? [added] : teachers?.length === 1 ? [teachers[0].id] : [])).filter((id) => teachers?.some((one) => one.id === id));
  const chosen = when === 'first' ? [ahead[0]] : when === 'second' ? [ahead[1]] : [...some].filter((day) => ahead.includes(day)).sort();
  const first = teachers?.find(({ id }) => id === who[0]);
  const out = days?.filter((day) => ['asking', 'booked', 'nobody'].includes(day.status) && !isOver(day, now)) ?? [];
  const clash = out.find((day) => who.includes(day.teacher.id) && chosen.includes(day.day));

  const shut = chosen.find((day) => closed.includes(day));

  const can = useWhoCan(who[0], chosen, part, matches);
  const words = can && whoWords(can, chosen.length, (id) => {
    const match = matches?.find((one) => one.id === id);
    return match && otherName(match);
  });

  async function ask() {
    if (!(await run('ask', 'asking the bench for a day', () => askBench(request.current, who, chosen, part)))) return;
    haptics.success();
    request.current = newId();
    router.dismissTo('/days');
    router.push({ pathname: '/day/asked', params: { teacher: who[0], day: chosen[0] } });
  }

  const ready = who.length > 0 && chosen.length > 0 && !clash && !shut;
  return (
    <Screen
      gap={12}
      header={
        <PlainHeader title="Who is out?" back="/days">
          {!!teachers?.length && <TextLink label="Edit" onPress={() => router.push('/day/teachers')} />}
        </PlainHeader>
      }
      footer={
        teachers && teachers.length > 0 ? (
          <>
            {problem && <Problem>{problem}</Problem>}
            {shut ? (
              <>
                <SlimCallout icon="school" end={dateWords(shut)} spoken={`You are closed on ${dateWords(shut)}`}>
                  You are closed then
                </SlimCallout>
                <TextLink label="We are open" onPress={() => router.push('/day/closed')} />
              </>
            ) : clash ? (
              <SlimCallout icon="calendar" end={dateWords(clash.day)} spoken={`${clash.teacher.name} is already out on ${dateWords(clash.day)}`}>
                {`${clash.teacher.name} is already out`}
              </SlimCallout>
            ) : (
              ready &&
              words && (
                <SlimCallout icon={words.none ? 'leaf' : 'order'} end={words.count} spoken={`${words.first}. ${words.count}.`}>
                  {words.first}
                </SlimCallout>
              )
            )}
            <Button label={words?.none && ready ? 'Pick a backup plan' : 'Ask my bench'} busyLabel="Asking" busy={doing === 'ask'} disabled={!ready} onPress={ask} />
          </>
        ) : undefined
      }>
      {!teachers ? (
        error ? (
          <>
            <Problem>{explainBriefly(error)}</Problem>
            {/* eslint-disable-next-line no-restricted-syntax -- it is reported there, and the problem above stays. */}
            <Button kind="secondary" label="Try again" onPress={() => void again().catch(() => {})} />
          </>
        ) : (
          <EmptyResult opacity={1} />
        )
      ) : teachers.length === 0 ? (
        <>
          <Text type="lead">Add a teacher once. After that, a sick day is a few taps.</Text>
          <Button label="Add a teacher" onPress={() => router.push({ pathname: '/day/teacher', params: { from: 'out' } })} />
        </>
      ) : (
        <>
          <TeacherTiles teachers={teachers} selected={who} onPress={(id) => setPicked(toggle(who, id))} />
          <Text type="strong" style={styles.question} accessibilityRole="header">
            When?
          </Text>
          <ChoiceChips
            options={[
              { value: 'first', label: dayWords(ahead[0], today) },
              { value: 'second', label: dayWords(ahead[1], today) },
              { value: 'some', label: 'Pick days' },
            ]}
            selected={when}
            onPress={setWhen}
          />
          {when === 'some' && (
            <Animated.View entering={soft(FadeInDown.duration(180))}>
              <DayPicker days={ahead} selected={some} onPress={(day) => setSome(toggle(some, day))} />
            </Animated.View>
          )}
          <Text type="strong" style={styles.question} accessibilityRole="header">
            How long?
          </Text>
          <ChoiceChips options={PARTS} selected={part} onPress={setPart} />
          {first && (
            <Animated.View key={first.id} entering={soft(FadeInDown.duration(180))} style={styles.plan}>
              <RowGroup>
                <ProfileRow
                  first
                  name="plan"
                  icon="listing"
                  tint={first.plan ? 4 : 0}
                  label={first.room ? `${first.room} plan` : 'Day plan'}
                  note={first.plan ? 'Ready. The sub sees it after a yes' : 'Not written yet. You can add it later'}
                  hint="Opens it so you can change it"
                  onPress={() => router.push({ pathname: '/day/plan/[id]', params: { id: first.id } })}
                />
              </RowGroup>
            </Animated.View>
          )}
        </>
      )}
    </Screen>
  );
}

/** Asks the server who could come, a moment after the last tap. Null while that is not known. */
function useWhoCan(teacher: string | undefined, days: readonly string[], part: Part, matches: unknown): WhoCan | null {
  const key = teacher && days.length > 0 ? [teacher, part, ...days].join() : null;
  const [answer, setAnswer] = useState<{ key: string; can: WhoCan } | null>(null);
  useEffect(() => {
    if (!key) return;
    let current = true;
    const [id, which, ...list] = key.split(',');
    const timer = setTimeout(() => {
      whoCan(id, list, which as Part)
        .then((can) => current && setAnswer({ key, can }))
        // The line stays away. Asking still works, and says what is wrong.
        .catch((error) => report(error, 'looking who can come'));
    }, 180);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // Someone who just joined or paused changes the answer.
  }, [key, matches]);
  return answer && answer.key === key ? answer.can : null;
}

type TeacherTilesProps = { teachers: readonly Teacher[]; selected: readonly string[]; onPress: (id: string) => void };

/** Two to a row. More than one can be out. */
function TeacherTiles({ teachers, selected, onPress }: TeacherTilesProps) {
  const largeText = useLargeText();
  return (
    <View style={styles.tiles}>
      {teachers.map(({ id, name, room, starts, ends }) => {
        const on = selected.includes(id);
        return (
          <Pressable
            key={id}
            onPressIn={haptics.select}
            onPress={() => onPress(id)}
            accessibilityRole="checkbox"
            accessibilityLabel={[name, room, `${timeWords(starts)} to ${timeWords(ends)}`].filter(Boolean).join(', ')}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.tile,
              largeText && styles.wide,
              on && styles.on,
              pressed ? { transform: [{ translateY: 3 }], boxShadow: 'none' } : { boxShadow: on ? `0 4px 0 ${Colors.leaf}` : `0 3px 0 ${Colors.lineShade}` },
            ]}>
            <Text type="strong" numberOfLines={2} style={on && styles.besideTick}>
              {name}
            </Text>
            <Text type="small" numberOfLines={1}>
              {room ?? `${timeWords(starts, true)} to ${timeWords(ends, true)}`}
            </Text>
            {on && (
              <Animated.View entering={soft(ZoomIn.duration(180))} style={styles.tick}>
                <Icon name="check" size={12} strokeWidth={3.5} color={Colors.white} />
              </Animated.View>
            )}
          </Pressable>
        );
      })}
      <Pressable
        onPressIn={haptics.press}
        onPress={() => router.push({ pathname: '/day/teacher', params: { from: 'out' } })}
        accessibilityRole="button"
        accessibilityLabel="Add a teacher"
        style={({ pressed }) => [styles.tile, styles.add, largeText && styles.wide, pressed && { backgroundColor: Colors.selected }]}>
        <Icon name="plus" size={20} strokeWidth={2.8} color={Colors.leaf} />
        <Text type="label" color="leaf">
          Add
        </Text>
      </Pressable>
    </View>
  );
}

/** Two weeks of school days. */
function DayPicker({ days, selected, onPress }: { days: readonly string[]; selected: readonly string[]; onPress: (day: string) => void }) {
  return <ChoiceChips options={days.map((day) => ({ value: day, label: dateWords(day) }))} selected={selected} onPress={onPress} />;
}

const styles = StyleSheet.create({
  question: { paddingTop: 6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, rowGap: 12 },
  tile: { width: '48%', flexGrow: 1, minHeight: 66, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14, borderWidth: 2, borderColor: Colors.line, borderRadius: Radius.tile, backgroundColor: Colors.white },
  wide: { width: '100%' },
  on: { borderColor: Colors.leaf, backgroundColor: Colors.selected },
  besideTick: { paddingRight: 18 },
  tick: { position: 'absolute', top: 7, right: 7, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.leaf },
  add: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 52, borderStyle: 'dashed', borderColor: Colors.secondaryLine, backgroundColor: 'transparent' },
  plan: { paddingTop: 6 },
});
