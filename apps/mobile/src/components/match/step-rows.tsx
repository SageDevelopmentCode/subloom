import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Tints } from '@/constants/theme';

export type StepRow = { icon: IconName; title: string; line?: string };

/** What happens, in order, as one card. */
export function StepRows({ steps }: { steps: readonly StepRow[] }) {
  return (
    <Card style={styles.card}>
      {steps.map(({ icon, title, line }, i) => (
        <View key={title} style={styles.row} accessible>
          <View style={[styles.badge, { backgroundColor: Tints[(i + 2) % Tints.length].bg }]}>
            <Icon name={icon} size={22} color={Tints[(i + 2) % Tints.length].ink} />
          </View>
          <View style={styles.fill}>
            <Text type="strong">{title}</Text>
            {line && (
              <Text type="body" color="muted">
                {line}
              </Text>
            )}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
});
