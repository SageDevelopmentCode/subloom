import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Sprout } from '@/components/art/step-marks';
import { Text } from '@/components/ui/text';

/** An empty part of the profile: what goes here and why it helps. */
export function EmptyPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Sprout width={96} height={96} />
      <Text type="title" style={styles.center}>
        {title}
      </Text>
      <Text type="lead" color="muted" style={styles.center}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 40 },
  center: { textAlign: 'center' },
});
