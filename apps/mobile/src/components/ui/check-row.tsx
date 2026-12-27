import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type CheckRowProps = { label: string; checked: boolean; wrong?: boolean; onPress: () => void };

/** One thing to say yes to. The whole row takes the tap. */
export function CheckRow({ label, checked, wrong, onPress }: CheckRowProps) {
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}>
      <Card style={[styles.row, wrong && styles.wrong]}>
        <View style={[styles.box, checked && styles.boxOn, wrong && styles.wrong]}>
          {checked && <Icon name="check" size={16} strokeWidth={3.5} color={Colors.white} />}
        </View>
        <Text type="bodyBold" style={styles.fill}>
          {label}
        </Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: 7,
    backgroundColor: Colors.white,
  },
  boxOn: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
  wrong: { borderColor: Colors.danger },
});
