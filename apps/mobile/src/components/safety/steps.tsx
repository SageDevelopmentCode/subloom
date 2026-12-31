import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import type { SafetyStep } from '@/lib/safety';

const SPOKEN = { done: 'Done', now: 'Now', later: 'Later' };

/** What happened, what happens next, and by when. Each step says who does it. */
export function Steps({ steps }: { steps: readonly SafetyStep[] }) {
  return (
    <Card style={styles.card}>
      {steps.map(({ title, line, state }, i) => (
        <View key={title} style={styles.step} accessible accessibilityLabel={`${SPOKEN[state]}. ${title}. ${line}`}>
          {i < steps.length - 1 && <View style={[styles.road, state === 'done' && styles.walked]} />}
          <View style={[styles.spot, styles[state]]}>
            {state === 'done' ? <Icon name="check" size={17} strokeWidth={3.4} color={Colors.white} /> : <View style={[styles.dot, state === 'now' && styles.dotNow]} />}
          </View>
          <View style={styles.words}>
            <Text type="strong" color={state === 'later' ? 'muted' : 'ink'} style={styles.title}>
              {title}
            </Text>
            <Text type="body" color="muted">
              {line}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

const SPOT = 32;

const styles = StyleSheet.create({
  card: { gap: 0, paddingTop: 15, paddingBottom: 4 },
  step: { flexDirection: 'row', gap: 13, paddingBottom: 13 },
  road: { position: 'absolute', left: SPOT / 2 - 2, top: SPOT, bottom: -2, width: 4, backgroundColor: Colors.track },
  walked: { backgroundColor: Colors.leafBright },
  spot: { width: SPOT, height: SPOT, alignItems: 'center', justifyContent: 'center', borderRadius: SPOT / 2 },
  done: { backgroundColor: Colors.leaf },
  now: { borderWidth: 2.5, borderColor: Colors.gold, backgroundColor: Colors.sun },
  later: { backgroundColor: Colors.idle },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.secondaryLine },
  dotNow: { backgroundColor: Colors.waitInk },
  words: { flex: 1, paddingTop: 1 },
  title: { fontSize: 16, lineHeight: 21 },
});
