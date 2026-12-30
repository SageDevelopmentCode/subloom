import { Children, Fragment, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { flowerOf } from '@/components/bench/flowers';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts, Radius, Tints } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useLargeText } from '@/lib/use-large-text';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text type="label" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Rows in one card, with a thin line between them. */
export function Rows({ children }: { children: ReactNode }) {
  return (
    <Card style={styles.rows}>
      {Children.toArray(children).map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={styles.line} />}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

/** The flower of a sub on the bench. */
export function Face({ place, size = 48 }: { place: number; size?: number }) {
  const { art: Flower, soft, edge } = flowerOf(place);
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2, borderColor: edge, backgroundColor: soft }]}>
      <Flower width={size * 0.8} height={size * 0.8} />
    </View>
  );
}

export function IconBadge({ icon, tint }: { icon: IconName; tint: number }) {
  return (
    <View style={[styles.badge, { backgroundColor: Tints[tint].bg }]}>
      <Icon name={icon} size={21} color={Tints[tint].ink} />
    </View>
  );
}

/** One amount, large enough to be the first thing they see. */
export function Amount({ children }: { children: string }) {
  return (
    <Text style={styles.amount} maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit>
      {children}
    </Text>
  );
}

type PayRowProps = {
  mark: ReactNode;
  title: string;
  line: string;
  /** At the end: an amount, or an amount that was paid. */
  amount?: string;
  paid?: 'got' | 'waits' | 'closed';
  /** It needs them, so the line stands out. */
  needs?: boolean;
  hint?: string;
  onPress?: () => void;
};

/** One day or one person, what about it, and how much. */
export function PayRow({ mark, title, line, amount, paid, needs, hint, onPress }: PayRowProps) {
  const largeText = useLargeText();
  const words = (
    <>
      {mark}
      <View style={[styles.words, largeText && styles.under]}>
        <View style={!largeText && styles.fill}>
          <Text type="strong">{title}</Text>
          <Text type={needs ? 'bodyBold' : 'body'} color={needs ? 'waitInk' : 'muted'}>
            {line}
          </Text>
        </View>
        {amount && (paid ? <PaidChip amount={amount} state={paid} /> : <Text type="big">{amount}</Text>)}
      </View>
    </>
  );
  const spoken = `${title}. ${line}${amount ? `. ${amount}` : ''}`;
  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={spoken}>
        {words}
      </View>
    );
  }
  return (
    <Pressable onPressIn={haptics.press} onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken} accessibilityHint={hint} style={({ pressed }) => [styles.row, pressed && styles.down]}>
      {words}
      <Icon name="forward" size={18} color={Colors.field} />
    </Pressable>
  );
}

const CHIPS = {
  got: { bg: Colors.done, ink: Colors.doneInk, icon: 'check' },
  waits: { bg: Colors.sun, ink: Colors.waitInk, icon: 'clock' },
  closed: { bg: Colors.idle, ink: Colors.muted, icon: 'check' },
} as const;

function PaidChip({ amount, state }: { amount: string; state: keyof typeof CHIPS }) {
  const { bg, ink, icon } = CHIPS[state];
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Icon name={icon} size={14} strokeWidth={3} color={ink} />
      <Text type="smallHeavy" style={{ color: ink }} maxFontSizeMultiplier={1.4}>
        {amount}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  section: { gap: 8 },
  rows: { gap: 0, paddingVertical: 3, paddingHorizontal: 5 },
  line: { height: 1, marginHorizontal: 10, backgroundColor: Colors.lineSoft },
  face: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  badge: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  amount: { fontFamily: Fonts.display, fontSize: 44, lineHeight: 54, letterSpacing: -0.9, color: Colors.ink, ...(Platform.OS === 'ios' && { transform: [{ translateY: 7 }] }) },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 9, borderRadius: 18 },
  down: { backgroundColor: Colors.selected },
  words: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  under: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
  chip: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingLeft: 8, paddingRight: 11, borderRadius: Radius.pill },
});
