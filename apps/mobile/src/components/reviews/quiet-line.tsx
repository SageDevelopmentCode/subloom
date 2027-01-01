import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type QuietLineProps = { label: string; end?: string | null; hint?: string; onPress: () => void };

/** One thin line to tap: what it is about on the left, and how long or what next on the right. */
export function QuietLine({ label, end, hint, onPress }: QuietLineProps) {
  return (
    <Pressable
      onPressIn={haptics.select}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, end].filter(Boolean).join('. ')}
      accessibilityHint={hint}
      style={({ pressed }) => [styles.line, pressed && { opacity: 0.55 }]}>
      <View style={styles.ends}>
        <Text type="label" color="leaf" style={styles.start}>
          {label}
        </Text>
        {!!end && <Text type="note">{end}</Text>}
      </View>
      <Icon name="forward" size={16} color={Colors.field} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  // When both don't fit, the end goes under the start.
  ends: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  start: { flexGrow: 1 },
});
