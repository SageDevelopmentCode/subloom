import { StyleSheet, View, type ViewProps } from 'react-native';

import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';

export function Card({ style, ...rest }: ViewProps) {
  return <View style={[styles.card, style]} {...rest} />;
}

/** A small status pill. */
export function Badge({ label, tone }: { label: string; tone: 'done' | 'wait' | 'idle' | 'fix' }) {
  return (
    <View style={[styles.badge, { backgroundColor: TONES[tone].bg }]}>
      <Text type="smallHeavy" style={{ color: TONES[tone].ink }} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

const TONES = {
  done: { bg: Colors.done, ink: Colors.doneInk },
  wait: { bg: Colors.sun, ink: Colors.waitInk },
  idle: { bg: Colors.idle, ink: Colors.muted },
  fix: { bg: Colors.dangerSoft, ink: Colors.danger },
};

const styles = StyleSheet.create({
  card: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
    boxShadow: `0 3px 0 ${Colors.lineShade}`,
  },
  badge: { flexShrink: 0, paddingVertical: 4, paddingHorizontal: 11, borderRadius: Radius.pill },
});
