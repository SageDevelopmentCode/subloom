import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { dayNames, reasonWords, type Match } from '@/lib/match';
import { shiftPay } from '@/lib/rate';

/** What was asked, for both sides: the days, what for, and the pay. */
export function InviteFacts({ match }: { match: Match }) {
  const days = dayNames(match.days);
  const reasons = reasonWords(match.reasons);
  return (
    <View style={styles.facts}>
      <Fact icon="calendar" title={days.charAt(0).toUpperCase() + days.slice(1)} line={`For ${reasons}`} />
      <Fact icon="card" title={`$${match.rate} an hour`} line={`${shiftPay(match.rate, 7)} for a 7-hour day`} />
    </View>
  );
}

function Fact({ icon, title, line }: { icon: IconName; title: string; line: string }) {
  return (
    <View style={styles.fact} accessible>
      <View style={styles.badge}>
        <Icon name={icon} size={22} color={Colors.leaf} />
      </View>
      <View style={styles.fill}>
        <Text type="strong">{title}</Text>
        <Text type="body" color="muted">
          {line}
        </Text>
      </View>
    </View>
  );
}

/** The school's own words. */
export function Message({ from, children }: { from: string; children: string }) {
  return (
    <View style={styles.message} accessible>
      <Text type="note">{from}</Text>
      <Text type="lead">{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  facts: { gap: 13 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: Colors.selected },
  // One square corner, like something somebody said.
  message: { gap: 3, paddingVertical: 13, paddingHorizontal: 16, borderRadius: Radius.tile, borderTopLeftRadius: 5, backgroundColor: Colors.sunSoft },
});
