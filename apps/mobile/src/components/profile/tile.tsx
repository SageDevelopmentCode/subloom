import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Hues, Radius, type Hue } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useGlow } from '@/lib/use-glow';

type TileProps = PropsWithChildren<{
  /** Matches the name a save gives, so the tile can light up afterward. */
  name: string;
  hue: Hue;
  /** Everything on it in one sentence. */
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}>;

/** A colored card that sinks onto its edge when pressed, and lights up when a save has just changed it. */
export function Tile({ name, hue, label, onPress, style, children }: TileProps) {
  const glow = useGlow(name);
  const lit = useAnimatedStyle(() => ({ opacity: glow.get() }));
  const { bg, edge } = Hues[hue];
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: bg, borderColor: edge },
        pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 ${edge}` },
        style,
      ]}>
      <Animated.View pointerEvents="none" style={[styles.lit, lit]} />
      {children}
    </Pressable>
  );
}

type FactTileProps = { name: string; hue: Hue; icon: IconName; value: string; label: string; onPress: () => void };

/** One answer, large, with what it is underneath. */
export function FactTile({ name, hue, icon, value, label, onPress }: FactTileProps) {
  return (
    <Tile name={name} hue={hue} label={`${label}: ${value}`} onPress={onPress} style={styles.fact}>
      <View style={styles.top}>
        <TileIcon icon={icon} hue={hue} />
        <Icon name="forward" size={18} color={Hues[hue].ink} />
      </View>
      <View>
        <Text type="big">{value}</Text>
        <Text type="note">{label}</Text>
      </View>
    </Tile>
  );
}

export function TileIcon({ icon, hue }: { icon: IconName; hue: Hue }) {
  return (
    <View style={[styles.icon, hue === 'white' && { backgroundColor: Colors.selected }]}>
      <Icon name={icon} size={22} color={hue === 'white' ? Colors.leaf : Hues[hue].ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { gap: 12, padding: 15, borderWidth: 1.5, borderRadius: Radius.card },
  lit: { ...StyleSheet.absoluteFill, borderRadius: Radius.card - 2, borderWidth: 3, borderColor: Colors.leafBright, backgroundColor: Colors.mint },
  fact: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: Colors.white },
});
