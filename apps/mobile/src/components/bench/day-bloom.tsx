import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { flowerOf } from '@/components/bench/flowers';
import { Opened } from '@/components/match/hire-path';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { soft } from '@/lib/soft';
import { DAYS, type Day } from '@/lib/week';

/** One flower after another, slow enough to follow. */
const START = 380;
const EACH = 230;

type DayBloomProps = {
  /** The days that just opened. */
  days: readonly Day[];
  /** Their place on the bench, which decides their flower there too. */
  place: number;
  /** How many subs are free each day now. Left out where there is nothing to count. */
  counts?: readonly number[];
  /** Plays once. Without it the finished picture is simply there. */
  move: boolean;
};

/** The week of whoever just joined. Each day blooms in turn, and its count goes up with it. */
export function DayBloom({ days, place, counts, move }: DayBloomProps) {
  const still = useReducedMotion();
  const playing = move && !still;
  const [open, setOpen] = useState(playing ? 0 : days.length);
  const order = DAYS.filter(({ value }) => days.includes(value)).map(({ value }) => value);

  useEffect(() => {
    if (!playing || open >= order.length) return;
    const timer = setTimeout(() => setOpen(open + 1), open === 0 ? START : EACH);
    return () => clearTimeout(timer);
  }, [playing, open, order.length]);

  return (
    <View
      style={styles.week}
      accessible
      accessibilityLabel={DAYS.map(({ value, name }, i) => (counts ? `${name}, ${counts[i]} free` : days.includes(value) ? name : '')).filter(Boolean).join('. ')}>
      {DAYS.map(({ value, short }, i) => {
        const turn = order.indexOf(value);
        const isNew = turn >= 0;
        const opened = isNew && turn < open;
        const count = counts && (isNew && !opened ? counts[i] - 1 : counts[i]);
        return (
          <View key={value} style={styles.day}>
            <Text type="smallHeavy" color={isNew ? 'ink' : 'muted'} maxFontSizeMultiplier={1.2}>
              {short}
            </Text>
            <View style={styles.spot}>{opened ? <Opened art={flowerOf(place).art} move={playing} size={SIZE} /> : <View style={styles.dot} />}</View>
            {count !== undefined && (
              // A new number is a new pill, so it pops as it goes up.
              <Animated.View key={count} entering={opened && playing ? soft(ZoomIn.duration(260)) : undefined} style={[styles.count, count === 0 && styles.gap]}>
                <Text type="label" style={{ color: count === 0 ? Colors.waitInk : Colors.doneInk }} maxFontSizeMultiplier={1.2}>
                  {count}
                </Text>
              </Animated.View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const SIZE = 46;

const styles = StyleSheet.create({
  week: { flexDirection: 'row', zIndex: 1 },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  spot: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 14, height: 14, borderWidth: 3, borderColor: Colors.secondaryLine, borderRadius: 7, backgroundColor: Colors.white },
  count: { minWidth: 36, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: Colors.done },
  gap: { backgroundColor: Colors.sun },
});
