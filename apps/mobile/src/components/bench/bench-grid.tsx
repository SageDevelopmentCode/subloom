import type { ComponentType } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Bud } from '@/components/art/bud';
import { Aster, Cornflower, Poppy, Sprout, Sunflower } from '@/components/art/step-marks';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { freeCounts } from '@/lib/bench';
import { useBreeze, wave } from '@/lib/breeze';
import { haptics } from '@/lib/haptics';
import { dayStates, type SubView } from '@/lib/school-view';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { DAYS, weekWords } from '@/lib/week';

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

type BenchGridProps = { bench: readonly SubView[]; onOpen: (sub: SubView) => void };

/** Who is free when: a flower for a whole day, a bud for half of one, and how many there are each day. */
export function BenchGrid({ bench, onOpen }: BenchGridProps) {
  const largeText = useLargeText();
  const counts = freeCounts(bench);

  return (
    <Card style={styles.card}>
      {!largeText && (
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.name} />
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
      <View
        style={[styles.row, styles.counts]}
        accessible
        accessibilityLabel={counts.map(({ day, count }) => `${DAYS.find(({ value }) => value === day)!.name}, ${count} free`).join('. ')}>
        {!largeText && (
          <Text type="note" style={styles.name}>
            Free
          </Text>
        )}
        {counts.map(({ day, short, count }) => (
          <View key={day} style={styles.slot}>
            {largeText && <Text type="small">{short}</Text>}
            <View style={[styles.count, count === 0 && styles.gap]}>
              <Text type="label" style={{ color: count === 0 ? Colors.waitInk : Colors.doneInk }} maxFontSizeMultiplier={1.3}>
                {count}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** A bench with nobody on it yet: one sprout for each day, waiting. */
export function EmptyBed() {
  const breeze = useBreeze();
  return (
    <Card style={styles.bed} accessible accessibilityLabel="Nobody is on your bench yet">
      {DAYS.map(({ value, short }, i) => (
        <View key={value} style={styles.plot}>
          <Text type="smallHeavy" color="muted" maxFontSizeMultiplier={1.3}>
            {short}
          </Text>
          <Seedling breeze={breeze} order={i} />
          <View style={styles.soil} />
        </View>
      ))}
    </Card>
  );
}

function Seedling({ breeze, order }: { breeze: SharedValue<number>; order: number }) {
  const sway = useAnimatedStyle(() => ({ transform: [{ rotate: `${4 * wave(breeze.get(), 14, order * 0.17)}deg` }] }));
  return (
    <Animated.View style={[styles.seedling, sway]}>
      <Sprout width={40} height={40} />
    </Animated.View>
  );
}

const NAME = 68;

const styles = StyleSheet.create({
  card: { paddingVertical: 14, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  stacked: { gap: 1, paddingVertical: 10 },
  sub: { minHeight: 50, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  name: { width: NAME, paddingRight: 6 },
  day: { flex: 1, textAlign: 'center', paddingBottom: 8 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dash: { width: 10, height: 3, borderRadius: 2, backgroundColor: Colors.secondaryLine },
  counts: { paddingTop: 11, borderTopWidth: 1.5, borderTopColor: Colors.line },
  count: { minWidth: 34, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: Colors.done },
  gap: { backgroundColor: Colors.sun },
  bed: { flexDirection: 'row', paddingTop: 14, paddingBottom: 18, paddingHorizontal: 10 },
  plot: { flex: 1, alignItems: 'center', gap: 6 },
  seedling: { transformOrigin: 'bottom', marginBottom: -9, zIndex: 1 },
  soil: { width: 44, height: 12, borderRadius: 6, backgroundColor: '#C99A66' },
});
