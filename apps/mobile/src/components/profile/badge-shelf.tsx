import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { evenRows } from '@/lib/rows';
import { soft } from '@/lib/soft';
import { useLargeText } from '@/lib/use-large-text';

export type ShelfBadge = { key: string; icon: IconName; label: string; /** A second, quieter line. */ note?: string };

type BadgeShelfProps = {
  badges: readonly ShelfBadge[];
  /** Our team stands behind these, so they get a seal with a check. */
  checked?: boolean;
  /** Lined up with a heading on the left, not in the middle. */
  left?: boolean;
};

const SIZE = 60;

/** What they have earned, side by side. The rows stay even however many there are. */
export function BadgeShelf({ badges, checked = false, left = false }: BadgeShelfProps) {
  const most = useLargeText() ? 2 : 3;
  return (
    <View style={styles.shelf}>
      {evenRows(badges, most).map((row, r) => (
        <View key={row[0].key} style={[styles.row, left && styles.left]}>
          {row.map(({ key, icon, label, note }, i) => (
            <View
              key={key}
              accessible
              accessibilityLabel={[label, checked && 'checked', note].filter(Boolean).join(', ')}
              style={[styles.badge, { width: `${100 / most}%` }]}>
              <Animated.View entering={soft(ZoomIn.delay(180 + (r * most + i) * 70).duration(320))} style={styles.mark}>
                {checked ? <Seal /> : <View style={styles.round} />}
                <Icon name={icon} size={26} color={checked ? Colors.doneInk : Colors.waitInk} />
                {checked && (
                  <View style={styles.check}>
                    <Icon name="check" size={12} strokeWidth={4} color={Colors.white} />
                  </View>
                )}
              </Animated.View>
              <Text type="tile" style={styles.words} maxFontSizeMultiplier={1.6}>
                {label}
              </Text>
              {note && (
                <Text type="small" style={styles.words} maxFontSizeMultiplier={1.6}>
                  {note}
                </Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A circle with a soft wavy edge. */
const SEAL = (() => {
  const points = 12;
  const at = (turn: number, far: number) => {
    const angle = (turn * 2 * Math.PI) / points;
    return `${(30 + far * Math.sin(angle)).toFixed(1)} ${(30 - far * Math.cos(angle)).toFixed(1)}`;
  };
  const waves = Array.from({ length: points }, (_, i) => `Q${at(i + 0.5, 32.5)} ${at(i + 1, 26.5)}`);
  return `M${at(0, 26.5)}${waves.join('')}z`;
})();

function Seal() {
  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 60 60" style={StyleSheet.absoluteFill}>
      <Path d={SEAL} fill={Colors.done} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  shelf: { gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'center' },
  left: { justifyContent: 'flex-start' },
  badge: { alignItems: 'center', paddingHorizontal: 4 },
  mark: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  round: { position: 'absolute', width: 54, height: 54, borderRadius: 27, backgroundColor: Colors.sunSoft },
  check: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
    borderRadius: 11,
    backgroundColor: Colors.leaf,
  },
  words: { textAlign: 'center' },
});
