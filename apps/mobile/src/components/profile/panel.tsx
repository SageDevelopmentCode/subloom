import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useGlow } from '@/lib/use-glow';

/** A card made of parts. */
export function Panel({ style, ...rest }: ViewProps) {
  return <Card style={[styles.panel, style]} {...rest} />;
}

/** Between two parts of a panel. */
export function Hairline({ upright = false }: { upright?: boolean }) {
  return <View style={upright ? styles.upright : styles.across} />;
}

type CellProps = PropsWithChildren<{
  /** Matches the name a save gives, so the cell can light up afterward. */
  name: string;
  /** Everything in it in one sentence. */
  label: string;
  onPress: () => void;
  /** Shows a small pencil, where nothing else says it can be changed. */
  editable?: boolean;
  style?: StyleProp<ViewStyle>;
}>;

/** One part of a panel that opens something. It lights up when a save has just changed it. */
export function Cell({ name, label, onPress, editable = false, style, children }: CellProps) {
  const glow = useGlow(name);
  const lit = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={editable ? 'Opens it so you can change it' : undefined}
      style={({ pressed }) => [styles.cell, pressed && styles.pressed, style]}>
      <Animated.View pointerEvents="none" style={[styles.lit, lit]} />
      {children}
      {editable && (
        <View style={styles.pencil}>
          <Icon name="pencil" size={15} strokeWidth={2.4} color={Colors.leafBright} />
        </View>
      )}
    </Pressable>
  );
}

type FigureProps = { name: string; value: string; label: string; onPress: () => void };

/** One answer, large, with what it is underneath. */
export function Figure({ name, value, label, onPress }: FigureProps) {
  return (
    <Cell name={name} label={`${label}: ${value}`} onPress={onPress} editable style={styles.figure}>
      {/* Several age groups are too long for the large size. */}
      <Text type="big" style={value.length > 14 ? styles.longValue : styles.value}>
        {value}
      </Text>
      <Text type="note">{label}</Text>
    </Cell>
  );
}

/** A heading inside a panel. */
export function PanelTitle({ children }: PropsWithChildren) {
  return (
    <Text type="big" style={styles.title}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  panel: { paddingVertical: 6, paddingHorizontal: 6 },
  across: { height: 1.5, marginHorizontal: 10, marginVertical: 2, backgroundColor: Colors.lineSoft },
  upright: { width: 1.5, marginVertical: 10, marginHorizontal: 2, backgroundColor: Colors.lineSoft },
  cell: { minHeight: 56, padding: 10, borderRadius: 18 },
  pressed: { backgroundColor: Colors.selected },
  lit: { ...StyleSheet.absoluteFill, borderRadius: 18, backgroundColor: Colors.mint },
  pencil: { position: 'absolute', top: 14, right: 10 },
  // The pencil keeps its own space, so a long answer never runs under it.
  figure: { flex: 1, gap: 1, paddingVertical: 14, paddingRight: 30 },
  // Baloo sits high in its line, so this brings it to the middle.
  title: { fontSize: 20, lineHeight: 26, paddingTop: 3 },
  value: { fontSize: 25, lineHeight: 32, color: Colors.leaf },
  longValue: { fontSize: 18, lineHeight: 23, color: Colors.leaf },
});
