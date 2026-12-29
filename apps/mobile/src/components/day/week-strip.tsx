import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Sunflower } from '@/components/art/step-marks';
import { Opened } from '@/components/match/hire-path';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { markMomentsSeen, seenMoments } from '@/lib/moments-seen';
import { bookedKey, dateWords, shortParts, weekOf, type SubDay } from '@/lib/shifts';

const SETTLE = 420;
const EACH = 200;

type WeekStripProps = { day: SubDay; /** Every booked day, also at other schools. */ booked: readonly SubDay[]; userId: string };

/** The week of a day they said yes to. The first time, its days turn gold and bloom. */
export function WeekStrip({ day, booked, userId }: WeekStripProps) {
  const days = weekOf(day.day);
  const mine = days.map((one) => booked.find((other) => other.day === one));
  // Decided once, as it opens. Coming back finds the finished week.
  const [fresh] = useState(() => {
    const seen = seenMoments(userId);
    return day.status === 'booked' && !seen.includes(bookedKey(day)) ? mine.flatMap((one) => (one && !seen.includes(bookedKey(one)) ? [one.id] : [])) : [];
  });
  const [open, setOpen] = useState(fresh.length === 0);

  useEffect(() => {
    if (fresh.length === 0) return;
    const timer = setTimeout(() => {
      markMomentsSeen(userId, fresh.map((id) => ({ key: bookedKey({ id }) })));
      setOpen(true);
      haptics.success();
      AccessibilityInfo.announceForAccessibility('You are booked!');
    }, SETTLE);
    return () => clearTimeout(timer);
  }, [fresh, userId]);

  return (
    <View style={styles.week} accessible accessibilityLabel={mine.some(Boolean) ? `Booked ${mine.flatMap((one) => (one ? [dateWords(one.day)] : [])).join(', ')}` : undefined}>
      {days.map((one, i) => {
        const found = mine[i];
        const isNew = !!found && fresh.includes(found.id);
        return <Tile key={one} date={one} booked={!!found && (open || !isNew)} moves={isNew} wait={isNew ? fresh.indexOf(found.id) * EACH : 0} here={one === day.day} />;
      })}
    </View>
  );
}

function Tile({ date, booked, moves, wait, here }: { date: string; booked: boolean; moves: boolean; wait: number; here: boolean }) {
  const still = useReducedMotion();
  const gold = useSharedValue(booked ? 1 : 0);
  const [shows, setShows] = useState(booked);
  useEffect(() => {
    if (!booked || gold.get() === 1) return;
    gold.set(still ? 1 : withDelay(wait, withTiming(1, { duration: 420 })));
    const timer = setTimeout(() => setShows(true), still ? 0 : wait);
    return () => clearTimeout(timer);
  }, [booked, gold, still, wait]);
  const back = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(gold.get(), [0, 1], [Colors.white, Colors.sun]),
    borderColor: interpolateColor(gold.get(), [0, 1], [Colors.line, Colors.gold]),
  }));
  const { weekday, number } = shortParts(date);
  return (
    <Animated.View style={[styles.tile, back, here && styles.here, moves && styles.over]}>
      <Text type="smallHeavy" color={booked ? 'waitInk' : 'muted'} maxFontSizeMultiplier={1.2}>
        {weekday}
      </Text>
      <View style={styles.spot}>{shows ? <Opened art={Sunflower} move={moves} size={32} /> : <View style={styles.dot} />}</View>
      <Text type="label" color={booked ? 'waitInk' : 'muted'} maxFontSizeMultiplier={1.2}>
        {number}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 7, zIndex: 1 },
  tile: { flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, borderWidth: 1.5, borderRadius: 16 },
  here: { borderWidth: 2.5 },
  // Its petals pass over the days beside it.
  over: { zIndex: 1 },
  spot: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.line },
});
