import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';
import { DAYS, toggleDay, toggleHalf, type Half, type Week } from '@/lib/week';

type WeekGridProps = { week: Week; onChange: (week: Week) => void; wrong?: boolean };

const HALVES: { half: Half; label: string; one: string }[] = [
  { half: 'mornings', label: 'Mornings', one: 'morning' },
  { half: 'afternoons', label: 'Afternoons', one: 'afternoon' },
];

/** A school week, a morning and an afternoon for each day. Tapping the name of a day takes both. */
export function WeekGrid({ week, onChange, wrong }: WeekGridProps) {
  return (
    <Card style={[styles.card, wrong && { borderColor: Colors.danger }]}>
      <View style={styles.row}>
        {DAYS.map(({ value, short, name }) => {
          const full = week.mornings.includes(value) && week.afternoons.includes(value);
          return (
            <Pressable
              key={value}
              onPressIn={haptics.select}
              onPress={() => onChange(toggleDay(week, value))}
              accessibilityRole="checkbox"
              accessibilityLabel={`All of ${name}`}
              accessibilityState={{ checked: full }}
              style={({ pressed }) => [styles.day, full && styles.dayOn, pressed && styles.dayDown]}>
              <Text type="label" color={full ? 'leaf' : 'ink'} maxFontSizeMultiplier={1.25}>
                {short}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {HALVES.map(({ half, label, one }) => (
        <View key={half} style={styles.half}>
          <Text type="small">{label}</Text>
          <View style={styles.row}>
            {DAYS.map(({ value, name }) => {
              const on = week[half].includes(value);
              return (
                <Pressable
                  key={value}
                  onPressIn={haptics.select}
                  onPress={() => onChange(toggleHalf(week, half, value))}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${name} ${one}`}
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [
                    styles.cell,
                    on && styles.cellOn,
                    pressed
                      ? { transform: [{ translateY: 2 }] }
                      : { boxShadow: `0 3px 0 ${on ? Colors.leafDark : Colors.lineShade}` },
                  ]}>
                  {on ? (
                    <Animated.View entering={soft(ZoomIn.duration(160))}>
                      <Icon name="check" size={24} strokeWidth={3.2} color={Colors.white} />
                    </Animated.View>
                  ) : (
                    <Icon name="plus" size={20} strokeWidth={2.6} color={Colors.field} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, paddingTop: 12, paddingBottom: 16, paddingHorizontal: 12 },
  row: { flexDirection: 'row', gap: 7 },
  half: { gap: 6 },
  // A light back, so the names look like something to tap too.
  day: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.sand },
  dayOn: { backgroundColor: Colors.mint },
  dayDown: { backgroundColor: Colors.selected },
  cell: {
    flex: 1,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.secondaryLine,
    borderRadius: 16,
    backgroundColor: Colors.cream,
  },
  cellOn: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
});
