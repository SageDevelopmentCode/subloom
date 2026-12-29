import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Tints } from '@/constants/theme';

export type Fact = { icon: IconName; tint: number; title: string; line?: string | null };

/** A card of short facts, one under the other. Without a line it is one thing to read. */
export function Facts({ facts, children }: { facts: readonly Fact[]; children?: ReactNode }) {
  return (
    <Card style={styles.card}>
      {facts.map(({ icon, tint, title, line }, i) => (
        <Fragment key={title}>
          {i > 0 && <View style={styles.line} />}
          <View style={styles.fact} accessible>
            <View style={[styles.badge, { backgroundColor: Tints[tint].bg }]}>
              <Icon name={icon} size={20} color={Tints[tint].ink} />
            </View>
            <View style={styles.words}>
              <Text type="strong" style={styles.title}>
                {title}
              </Text>
              {!!line && (
                <Text type="body" color="muted">
                  {line}
                </Text>
              )}
            </View>
          </View>
        </Fragment>
      ))}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9, paddingVertical: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  words: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21 },
  line: { height: 1, marginLeft: 50, backgroundColor: Colors.lineSoft },
});
