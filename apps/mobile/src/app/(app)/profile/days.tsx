import { router, useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse } from 'react-native-svg';

import { Bud } from '@/components/art/bud';
import { Sunflower } from '@/components/art/step-marks';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useDays } from '@/lib/days';
import { calendarWeeks, daysOff, daysOffWords, isFree, type CalendarDay, type DayChange } from '@/lib/days-off';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { dayOf, shortDay } from '@/lib/month';
import { report } from '@/lib/report';
import { setDay } from '@/lib/schools-api';
import { useSession } from '@/lib/session';
import { DAYS, type Week } from '@/lib/week';

/** The next six weeks. A tap switches one day, and it is saved at once. */
export default function DaysOff() {
  const { account, refresh } = useSession();
  const { subDays } = useDays();
  const [now] = useState(() => Date.now());
  const [weeks] = useState(() => calendarWeeks(now));
  const [changes, setChanges] = useState<readonly DayChange[]>(account?.days ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const today = dayOf(new Date(now));
  const { free_mornings = [], free_afternoons = [] } = account?.sub ?? {};
  const week = { mornings: free_mornings, afternoons: free_afternoons } as Week;

  // One after another, so two quick taps on the same day end where the finger did.
  const line = useRef(Promise.resolve());
  const turns = useRef(new Map<string, number>());
  const changed = useRef(false);

  const bookedOn = (day: string) => subDays?.find((one) => one.day === day && one.status === 'booked');

  function tap(one: CalendarDay) {
    const was = isFree(one, week, changes);
    const turn = (turns.current.get(one.day) ?? 0) + 1;
    turns.current.set(one.day, turn);
    const show = (free: boolean) => setChanges((all) => [...all.filter(({ day }) => day !== one.day), { day: one.day, free }]);
    show(!was);
    setProblem(null);
    haptics.select();
    AccessibilityInfo.announceForAccessibility(was ? 'Off' : 'Free');
    line.current = line.current.then(async () => {
      try {
        await setDay(one.day, !was);
        changed.current = true;
      } catch (error) {
        report(error, 'changing a day off');
        // A newer tap on the same day decides for itself.
        if (turns.current.get(one.day) !== turn) return;
        show(was);
        haptics.error();
        setProblem(`${shortDay(one.date)} is not changed. ${explainBriefly(error)}`);
      }
    });
  }

  // My week shows the same days, so it hears about them on the way back.
  useFocusEffect(
    useCallback(
      () => () => {
        void line.current.then(() => {
          // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
          if (changed.current) refresh().catch(() => {});
        });
      },
      [refresh]
    )
  );

  const off = daysOffWords(daysOff(week, changes, today), today);
  return (
    <Screen gap={14} header={<PlainHeader title="Days off" back="/home" />} footer={problem ? <Problem>{problem}</Problem> : undefined}>
      <Text type="lead" color="muted">
        Tap a day to switch it between free and off. Your usual week stays the same.
      </Text>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {DAYS.map(({ value, short }) => (
          <Text key={value} type="smallHeavy" style={styles.head} maxFontSizeMultiplier={1.3}>
            {short}
          </Text>
        ))}
      </View>
      <View style={styles.weeks}>
        {weeks.map((days, i) => (
          <View key={days[0].day} style={styles.week}>
            {/* The month once, above the first week that starts in it. */}
            {(i === 0 || monthOf(days[0]) !== monthOf(weeks[i - 1][0])) && (
              <Text type="strong" accessibilityRole="header" style={i > 0 && styles.month}>
                {days[0].date.toLocaleDateString('en-US', { month: 'long' })}
              </Text>
            )}
            <View style={styles.row}>
              {days.map((one) => {
                const booked = one.past ? undefined : bookedOn(one.day);
                return booked ? (
                  <BookedTile key={one.day} one={one} school={booked.school} today={one.day === today} onOpen={() => router.push({ pathname: '/day/[id]', params: { id: booked.id } })} />
                ) : (
                  <DayTile key={one.day} one={one} free={isFree(one, week, changes)} today={one.day === today} onTap={tap} />
                );
              })}
            </View>
          </View>
        ))}
      </View>
      <Text type="strong" style={styles.center}>
        {off ?? 'No days off coming up'}
      </Text>
      <Note icon="eye">Schools that have you on their bench see your days off.</Note>
    </Screen>
  );
}

const monthOf = ({ day }: CalendarDay) => day.slice(0, 7);

type DayTileProps = { one: CalendarDay; free: boolean; today: boolean; onTap: (one: CalendarDay) => void };

/** One day: an open flower while they are free, and a bud when they are not. */
const DayTile = memo(function DayTile({ one, free, today, onTap }: DayTileProps) {
  const still = useReducedMotion();
  const open = useSharedValue(free ? 1 : 0);
  useEffect(() => {
    const target = free ? 1 : 0;
    if (open.get() !== target) open.set(still ? target : withTiming(target, { duration: free ? 420 : 260, easing: free ? Easing.out(Easing.back(2)) : Easing.inOut(Easing.quad) }));
  }, [open, free, still]);
  const flower = useAnimatedStyle(() => ({ opacity: open.get() < 0.05 ? 0 : 1, transform: [{ scale: Math.max(open.get(), 0.01) }, { rotate: `${(1 - open.get()) * 70}deg` }] }));
  const bud = useAnimatedStyle(() => {
    const shut = Math.max(0, 1 - open.get());
    return { opacity: shut < 0.05 ? 0 : 0.75, transform: [{ scale: Math.max(shut, 0.01) }] };
  });
  const name = one.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  // A new month that starts in the middle of a week says so itself.
  const number = one.date.getDate() === 1 && one.weekday !== 'mon' ? shortDay(one.date) : one.date.getDate();
  if (one.past) {
    return (
      <View style={[styles.day, styles.past]} accessible accessibilityLabel={`${name}, over`}>
        <Text type="label" style={{ color: Colors.idleInk }} maxFontSizeMultiplier={1.3}>
          {number}
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => onTap(one)}
      accessibilityRole="switch"
      accessibilityLabel={today ? `Today, ${name}` : name}
      accessibilityState={{ checked: free }}
      accessibilityValue={{ text: free ? 'Free' : 'Off' }}
      style={({ pressed }) => [styles.day, free ? styles.free : styles.off, today && styles.today, pressed && styles.down]}>
      <Text type="label" style={{ color: free ? Colors.doneInk : Colors.muted }} maxFontSizeMultiplier={1.3}>
        {number}
      </Text>
      <View style={styles.mark}>
        <Animated.View style={[styles.piece, flower]}>
          <Blossom />
        </Animated.View>
        <Animated.View style={[styles.piece, bud]}>
          <Bud tip="#F48FB2" shade="#E0668F" width={15} height={18} />
        </Animated.View>
      </View>
      <Text type="smallHeavy" style={{ color: free ? Colors.doneInk : Colors.muted }} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {free ? 'Free' : 'Off'}
      </Text>
    </Pressable>
  );
});

/** A day they said yes to. It opens instead of switching, so nobody drops a school by accident. */
function BookedTile({ one, school, today, onOpen }: { one: CalendarDay; school: string; today: boolean; onOpen: () => void }) {
  const name = one.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${name}. Booked at ${school}`}
      accessibilityHint="Opens the day"
      style={({ pressed }) => [styles.day, styles.booked, today && styles.today, pressed && styles.down]}>
      <Text type="label" color="waitInk" maxFontSizeMultiplier={1.3}>
        {one.date.getDate() === 1 && one.weekday !== 'mon' ? shortDay(one.date) : one.date.getDate()}
      </Text>
      <View style={styles.mark}>
        <Sunflower width={25} height={25} />
      </View>
      <Text type="smallHeavy" color="waitInk" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>
        Booked
      </Text>
    </Pressable>
  );
}

const TURNS = [0, 72, 144, 216, 288];

/** Simple on purpose. There are thirty of them. */
function Blossom() {
  return (
    <Svg viewBox="0 0 24 24" width={23} height={23}>
      {TURNS.map((turn) => (
        <Ellipse key={turn} cx="12" cy="6.300" rx="4.300" ry="5.500" fill="#F48FB2" transform={`rotate(${turn} 12 12)`} />
      ))}
      <Circle cx="12" cy="12" r="3.600" fill="#FFC933" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 7 },
  head: { flex: 1, textAlign: 'center', color: Colors.muted },
  weeks: { gap: 8, marginTop: -6 },
  week: { gap: 7 },
  month: { paddingTop: 8 },
  day: { flex: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 1, paddingVertical: 6, borderWidth: 1.5, borderRadius: 16 },
  free: { borderColor: Colors.mintEdge, backgroundColor: Colors.mint },
  off: { borderColor: Colors.secondaryLine, borderStyle: 'dashed', backgroundColor: Colors.white },
  booked: { borderColor: Colors.gold, backgroundColor: Colors.sun },
  past: { borderColor: 'transparent', opacity: 0.55 },
  today: { borderWidth: 2.5, borderColor: Colors.leaf, borderStyle: 'solid' },
  down: { transform: [{ scale: 0.95 }] },
  mark: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  piece: { position: 'absolute' },
});
