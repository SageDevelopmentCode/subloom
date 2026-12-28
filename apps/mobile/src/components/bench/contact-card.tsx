import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { formatPhone } from '@/lib/validate';

type ContactCardProps = { name: string; line: string; phone: string | null | undefined; address?: string | null; onMessage: () => void };

/** A full name and a number, which only open on the bench. */
export function ContactCard({ name, line, phone, address, onMessage }: ContactCardProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.face}>
          <Text type="big" style={styles.initial} maxFontSizeMultiplier={1.1}>
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text type="big">{name}</Text>
          {phone && (
            <Text type="strong" color="leaf" selectable>
              {formatPhone(phone)}
            </Text>
          )}
        </View>
      </View>
      {address && (
        <Text type="lead" selectable>
          {address}
        </Text>
      )}
      <Text type="body" color="muted">
        {line}
      </Text>
      <View style={styles.actions}>
        <Action icon="chat" label="Message" onPress={onMessage} />
        {phone && <Action icon="phone" label="Call" onPress={() => void Linking.openURL(`tel:${phone}`).catch((error) => report(error, 'starting a call'))} />}
      </View>
    </Card>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPressIn={haptics.press} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.action, pressed && styles.down]}>
      <Icon name={icon} size={21} color={Colors.leaf} />
      <Text type="label" color="leaf" maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  face: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: Colors.sun },
  // Baloo sits high in its line, so this brings the letter to the middle.
  initial: { paddingTop: 5 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 18, backgroundColor: Colors.selected },
  down: { backgroundColor: Colors.mint },
});
