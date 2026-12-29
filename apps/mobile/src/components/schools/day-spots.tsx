import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { needSpots, sharedDays } from '@/lib/schools';
import { useLargeText } from '@/lib/use-large-text';
import { daysWords, type Day, type Week } from '@/lib/week';

type DaySpotsProps = { needs: readonly Day[]; week: Week; size?: number };

/** Monday to Friday. Green is a day the school needs and the sub is free, and a ring is one the sub is not. */
export function DaySpots({ needs, week, size = 30 }: DaySpotsProps) {
  const words = spotWords(needs, week);
  if (useLargeText()) return <Text type="bodyBold">{words}</Text>;
  return (
    <View style={styles.row} accessible accessibilityLabel={words}>
      {needSpots(needs, week).map(({ day, letter, how }) => (
        <View key={day} style={[styles.spot, { width: size, height: size, borderRadius: size / 2 }, styles[how]]}>
          <Text type="smallHeavy" style={{ color: how === 'both' ? Colors.white : how === 'needed' ? Colors.leaf : Colors.idleInk }} maxFontSizeMultiplier={1.1}>
            {letter}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What the circles say, for people who can't see them. */
export function spotWords(needs: readonly Day[], week: Week): string {
  const shared = sharedDays(needs, week);
  if (needs.length === 0) return 'Not looking right now';
  if (shared.length === 0) return `They need ${daysWords(needs)}. You are not free then`;
  return shared.length === needs.length ? `They need ${daysWords(needs)}, and you are free` : `They need ${daysWords(needs)}. You are free on ${daysWords(shared)}`;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  spot: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  both: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
  needed: { borderColor: Colors.leafDash, backgroundColor: Colors.white },
  none: { borderColor: Colors.idle, backgroundColor: Colors.idle },
});
