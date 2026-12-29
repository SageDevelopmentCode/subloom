import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import { useLargeText } from '@/lib/use-large-text';

export type Action = { icon: IconName; label: string; spoken?: string; onPress: () => void };

/** Two or three things to do about a day, side by side, or under each other when text is large. */
export function Actions({ actions }: { actions: readonly Action[] }) {
  const largeText = useLargeText();
  return (
    <View style={[styles.row, largeText && styles.stacked]}>
      {actions.map(({ icon, label, spoken, onPress }) => (
        <Pressable
          key={label}
          onPressIn={haptics.press}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={spoken ?? label}
          style={({ pressed }) => [styles.action, !largeText && styles.side, pressed ? styles.down : { boxShadow: `0 3px 0 ${Colors.mintEdge}` }]}>
          <Icon name={icon} size={20} color={Colors.leaf} />
          <Text type="label" color="leaf" maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const open = (link: string, place: string) => void Linking.openURL(link).catch((error) => report(error, place));
export const call = (phone: string) => open(`tel:${phone}`, 'starting a call');
export const directions = (address: string) =>
  open(`${Platform.OS === 'ios' ? 'https://maps.apple.com/?q=' : 'https://www.google.com/maps/search/?api=1&query='}${encodeURIComponent(address)}`, 'opening directions');

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 9, paddingBottom: 3 },
  stacked: { flexDirection: 'column' },
  side: { flex: 1, flexDirection: 'column', gap: 3, paddingVertical: 9 },
  action: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 6, borderRadius: 18, backgroundColor: Colors.mint },
  down: { transform: [{ translateY: 2 }], backgroundColor: Colors.done },
});
