import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Reference } from '@/lib/account';

type Check = { label: string; note: string; done: boolean };

/** Everything the team looks at, in order, and how far it is. Nothing here is for them to change. */
export function Checks({ references }: { references: readonly Reference[] }) {
  const heard = references.filter((one) => one.heard_at).length;
  const checks: Check[] = [
    { label: 'ID', note: 'Matched to your photo', done: true },
    { label: 'Offender list', note: 'Searched by our team', done: true },
    { label: 'References', note: `${heard} of ${references.length} answered`, done: heard === references.length },
    { label: 'Background check', note: 'After a school picks you. They run it and pay for it.', done: false },
  ];
  const done = checks.filter((one) => one.done).length;

  return (
    <Card style={styles.card}>
      <Text type="big">
        {done} of {checks.length} done
      </Text>
      <View>
        {checks.map((check, i) => (
          <View key={check.label} style={styles.check} accessible accessibilityLabel={`${check.label}, ${check.done ? 'done' : 'not yet'}. ${check.note}`}>
            <View style={styles.side}>
              <View style={[styles.stamp, check.done && styles.stampDone]}>
                {check.done ? <Icon name="check" size={20} strokeWidth={3.2} color={Colors.white} /> : <Icon name="dots" size={20} color={Colors.muted} />}
              </View>
              {i < checks.length - 1 && <View style={[styles.path, check.done && checks[i + 1].done && styles.pathDone]} />}
            </View>
            <View style={[styles.words, i < checks.length - 1 && styles.space]}>
              <Text type="strong">{check.label}</Text>
              <Text type="body" color="muted">
                {check.note}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, paddingVertical: 17, boxShadow: `0 4px 0 ${Colors.line}` },
  check: { flexDirection: 'row', gap: 14 },
  side: { alignItems: 'center' },
  stamp: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.secondaryLine,
    borderRadius: 19,
    backgroundColor: Colors.idle,
  },
  stampDone: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  path: { flex: 1, width: 4, backgroundColor: Colors.track },
  pathDone: { backgroundColor: Colors.leaf },
  words: { flex: 1, gap: 1, paddingTop: 1 },
  space: { paddingBottom: 20 },
});
