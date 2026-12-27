import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle } from 'react-native-reanimated';

import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Tints } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useGlow } from '@/lib/use-glow';

/** A card of rows. */
export function RowGroup({ children }: PropsWithChildren) {
  return <Card style={styles.card}>{children}</Card>;
}

type ProfileRowProps = {
  /** Matches the name a save gives, so the row can light up afterward. */
  name: string;
  icon: IconName;
  /** Which color pair the icon gets. */
  tint: number;
  label: string;
  note: string;
  /** Under the words, for something too long to go beside them. */
  below?: ReactNode;
  first?: boolean;
  hint?: string;
  onPress: () => void;
};

/** One line of the profile. It lights up for a moment when a save has just changed it. */
export function ProfileRow({ name, icon, tint, label, note, below, first, hint, onPress }: ProfileRowProps) {
  const glow = useGlow(name);
  const lit = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(glow.get(), [0, 1], [Colors.white, Colors.mint]) }));
  const { bg, ink } = Tints[tint % Tints.length];

  return (
    <Animated.View style={[styles.lit, lit]}>
      <Pressable
        onPressIn={haptics.select}
        onPress={onPress}
        accessible
        accessibilityRole="button"
        accessibilityHint={hint}
        style={({ pressed }) => [styles.row, !first && styles.line, pressed && { opacity: 0.55 }]}>
        <View style={[styles.badge, { backgroundColor: bg }]}>
          <Icon name={icon} size={23} color={ink} />
        </View>
        <View style={styles.words}>
          <Text type="strong" style={styles.label}>
            {label}
          </Text>
          <Text type="body" color="muted">
            {note}
          </Text>
          {below && <View style={styles.below}>{below}</View>}
        </View>
        <Icon name="forward" size={18} color={Colors.field} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0, padding: 0, paddingVertical: 0, paddingHorizontal: 0, overflow: 'hidden' },
  lit: { backgroundColor: Colors.white },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 13, marginHorizontal: 14, paddingVertical: 11 },
  line: { borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  badge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  words: { flex: 1, gap: 1 },
  label: { fontSize: 16, lineHeight: 21 },
  below: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 5 },
});
