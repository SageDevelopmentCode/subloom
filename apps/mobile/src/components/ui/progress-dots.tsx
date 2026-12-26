import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';

type Stop = { label: string; icon: IconName; state: 'done' | 'now' | 'later' };

/** Three round stops joined by lines, for a short run of parts within one screen. */
export function ProgressDots({ stops }: { stops: Stop[] }) {
  const now = stops.find((stop) => stop.state === 'now');
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={stops
        .map((stop) => `${stop.label}, ${{ done: 'done', now: 'now', later: 'to do' }[stop.state]}`)
        .join('. ')}
      accessibilityValue={now && { text: now.label }}>
      {stops.map((stop, i) => (
        <View key={stop.label} style={styles.stop}>
          {i < stops.length - 1 && (
            <View style={[styles.line, stop.state === 'done' && styles.lineDone]} />
          )}
          <View style={[styles.circle, styles[stop.state]]}>
            <Icon
              name={stop.state === 'done' ? 'check' : stop.icon}
              size={23}
              color={{ done: Colors.white, now: '#614300', later: Colors.idleInk }[stop.state]}
            />
          </View>
          <Text type="smallHeavy" color={stop.state === 'later' ? 'muted' : 'ink'}>
            {stop.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingTop: 6, paddingBottom: 2 },
  stop: { flex: 1, alignItems: 'center', gap: 9 },
  circle: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: Colors.leaf },
  now: { backgroundColor: Colors.sun, boxShadow: `0 0 0 3px ${Colors.white}, 0 0 0 5.5px ${Colors.gold}` },
  later: { backgroundColor: Colors.idle },
  lineDone: { backgroundColor: '#5E9A5A' },
  line: {
    position: 'absolute',
    top: 21,
    left: '50%',
    right: '-50%',
    marginHorizontal: 29,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E9DFC9',
  },
});
