import { StyleSheet, View } from 'react-native';

import { Panel, PanelTitle } from '@/components/profile/panel';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { Reference } from '@/lib/account';

type Check = { label: string; /** Only when the mark does not say it all. */ note?: string; done: boolean };

/** Everything the team looks at, in order, and how far it is. Nothing here is for them to change. */
export function Checks({ references }: { references: readonly Reference[] }) {
  const heard = references.filter((one) => one.heard_at).length;
  const checks: Check[] = [
    { label: 'ID', done: true },
    { label: 'Offender list', done: true },
    { label: 'References', note: `${heard} of ${references.length} answered`, done: heard === references.length },
    { label: 'Background check', note: 'After a school picks you. They pay.', done: false },
  ];
  const done = checks.filter((one) => one.done).length;

  return (
    <Panel style={styles.card}>
      <PanelTitle>
        {done} of {checks.length} done
      </PanelTitle>
      <View>
        {checks.map((check, i) => (
          <View key={check.label} style={styles.check} accessible accessibilityLabel={`${check.label}, ${check.done ? 'done' : 'not yet'}${check.note ? `. ${check.note}` : ''}`}>
            <View style={styles.side}>
              <View style={[styles.stamp, check.done && styles.stampDone]}>
                {check.done && <Icon name="check" size={15} strokeWidth={3.2} color={Colors.white} />}
              </View>
              {i < checks.length - 1 && <View style={[styles.path, check.done && checks[i + 1].done && styles.pathDone]} />}
            </View>
            <View style={[styles.words, i < checks.length - 1 && styles.space]}>
              <Text type="strong">{check.label}</Text>
              {check.note && (
                <Text type="body" color="muted">
                  {check.note}
                </Text>
              )}
            </View>
          </View>
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16, paddingVertical: 18, paddingHorizontal: 18 },
  check: { flexDirection: 'row', gap: 14 },
  side: { alignItems: 'center' },
  stamp: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.field,
    borderRadius: 13,
  },
  stampDone: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
  path: { flex: 1, width: 1.5, backgroundColor: Colors.secondaryLine },
  pathDone: { backgroundColor: Colors.leaf },
  // The name lines up with the middle of its mark.
  words: { flex: 1, gap: 1, paddingTop: 1 },
  space: { paddingBottom: 20 },
});
