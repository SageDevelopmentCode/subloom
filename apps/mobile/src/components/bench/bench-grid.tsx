import type { ComponentType, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Bud } from '@/components/art/bud';
import { Aster, Cornflower, Poppy, Sunflower } from '@/components/art/step-marks';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { freeCounts } from '@/lib/bench';
import { haptics } from '@/lib/haptics';
import { dayStates, type SubView } from '@/lib/school-view';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { DAYS, weekWords, type Day } from '@/lib/week';

/** Each sub has a flower of their own, so a row is easy to follow. `tip` and `shade` color its bud. */
const FLOWERS: { art: ComponentType<{ width: number; height: number }>; tip: string; shade: string }[] = [
  { art: Sunflower, tip: '#FFC933', shade: '#F2A81D' },
  { art: Aster, tip: '#C9A5EA', shade: '#A47CD0' },
  { art: Poppy, tip: '#F2785C', shade: '#D65440' },
  { art: Cornflower, tip: '#7DB2E8', shade: '#4E86C6' },
];
const HEAD = 34;

/** The flower of the sub in this place on the bench. */
export const flowerOf = (place: number) => FLOWERS[Math.max(place, 0) % FLOWERS.length].art;

type BenchGridProps = {
  bench: readonly SubView[];
  onOpen: (sub: SubView) => void;
  /** Looks for someone who is free that day. */
  onDay: (day: Day) => void;
  /** The button for the week as a whole. */
  footer: ReactNode;
};

/**
 * Who can cover each day: a flower for a whole day, a bud for half of one, and how many there are. Under
 * each day is a button to find someone for it, which is all there is while the bench is empty.
 */
export function BenchGrid({ bench, onOpen, onDay, footer }: BenchGridProps) {
  const largeText = useLargeText();
  const counts = freeCounts(bench);

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <Text type="strong" accessibilityRole="header">
          Who can cover each day
        </Text>
        <Text type="body" color="muted">
          {bench.length === 0 ? 'Nobody yet. Tap a day to find someone.' : 'Tap a day to find one more.'}
        </Text>
      </View>
      {!largeText && (
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {bench.length > 0 && <View style={styles.name} />}
          {DAYS.map(({ value, short }) => (
            <Text key={value} type="smallHeavy" style={styles.day}>
              {short}
            </Text>
          ))}
        </View>
      )}
      {bench.map((sub, i) => {
        const { art: Flower, tip, shade } = FLOWERS[i % FLOWERS.length];
        return (
          <Pressable
            key={sub.id}
            onPressIn={haptics.press}
            onPress={() => onOpen(sub)}
            accessibilityRole="button"
            accessibilityLabel={`${sub.name}. ${weekWords(sub) ?? ''}`}
            style={({ pressed }) => [largeText ? styles.stacked : styles.row, styles.sub, pressed && { opacity: 0.55 }]}>
            <Text type="label" style={!largeText && styles.name} numberOfLines={largeText ? 2 : 1} maxFontSizeMultiplier={1.6}>
              {largeText ? sub.name : firstName(sub.name)}
            </Text>
            {largeText ? (
              <Text type="body" color="muted">
                {weekWords(sub)}
              </Text>
            ) : (
              dayStates(sub).map(({ day, free }) => (
                <View key={day} style={styles.slot}>
                  {free === 'all' && <Flower width={HEAD} height={HEAD} />}
                  {free === 'half' && <Bud tip={tip} shade={shade} width={22} height={27} />}
                  {free === 'none' && <View style={styles.dash} />}
                </View>
              ))
            )}
          </Pressable>
        );
      })}
      <View style={[styles.row, bench.length > 0 && styles.counts]}>
        {!largeText && bench.length > 0 && (
          <Text type="note" style={styles.name} accessible={false}>
            Free
          </Text>
        )}
        {counts.map(({ day, short, count }) => {
          const name = DAYS.find(({ value }) => value === day)!.name;
          return (
            <Pressable
              key={day}
              onPressIn={haptics.press}
              onPress={() => onDay(day)}
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${count === 0 ? 'nobody' : count} free`}
              accessibilityHint={`Finds subs who are free on ${name}s`}
              style={styles.tap}>
              {({ pressed }) => (
                <>
                  {largeText && <Text type="small">{short}</Text>}
                  <View style={[styles.count, count === 0 && styles.gap, pressed ? styles.down : { boxShadow: `0 3px 0 ${count === 0 ? Colors.sunEdge : Colors.mintEdge}` }]}>
                    {count === 0 ? (
                      <Icon name="plus" size={19} strokeWidth={3} color={Colors.waitInk} />
                    ) : (
                      <Text type="label" style={{ color: Colors.doneInk }} maxFontSizeMultiplier={1.3}>
                        {count}
                      </Text>
                    )}
                  </View>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.footer}>{footer}</View>
    </Card>
  );
}

const NAME = 68;

const styles = StyleSheet.create({
  card: { paddingTop: 14, paddingBottom: 16, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  stacked: { gap: 1, paddingVertical: 10 },
  sub: { minHeight: 50, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  name: { width: NAME, paddingRight: 6 },
  day: { flex: 1, textAlign: 'center', paddingBottom: 8 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dash: { width: 10, height: 3, borderRadius: 2, backgroundColor: Colors.secondaryLine },
  counts: { paddingTop: 7, borderTopWidth: 1.5, borderTopColor: Colors.line },
  heading: { gap: 1, paddingBottom: 12 },
  footer: { paddingTop: 12 },
  tap: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3 },
  count: { minWidth: 42, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: Colors.done },
  gap: { backgroundColor: Colors.sun },
  down: { transform: [{ translateY: 2 }] },
});
