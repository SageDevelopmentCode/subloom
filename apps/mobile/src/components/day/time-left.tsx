import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { timeLeft } from '@/lib/shifts';

/** "8 min left", beside a heading. */
export function TimeLeft({ until, now }: { until: string; now: number }) {
  return (
    <View style={styles.pill} accessible>
      <Icon name="clock" size={15} strokeWidth={2.6} color={Colors.waitInk} />
      <Text type="smallHeavy" style={{ color: Colors.waitInk }} maxFontSizeMultiplier={1.3}>
        {timeLeft(until, now)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 11, borderRadius: Radius.pill, backgroundColor: Colors.sun },
});
