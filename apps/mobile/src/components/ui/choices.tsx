import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, ZoomIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius, Tints } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';
import { useLargeText } from '@/lib/use-large-text';

export type Option<T extends string> = { value: T; label: string };
type TileOption<T extends string> = Option<T> & { icon: IconName };

type ChoiceTilesProps<T extends string> = {
  options: readonly TileOption<T>[];
  selected: readonly T[];
  onPress: (value: T) => void;
  /** Several tiles can be on at once. */
  multiple?: boolean;
  minHeight?: number;
  /** How many to a row. */
  columns?: 2 | 3;
  wrong?: boolean;
};

/** Three to a row, or two when text is large, each with an icon badge and a tick when chosen. */
export function ChoiceTiles<T extends string>({
  options,
  selected,
  onPress,
  multiple,
  minHeight = 92,
  columns: most = 3,
  wrong,
}: ChoiceTilesProps<T>) {
  const columns = useLargeText() ? 2 : most;
  const rows: TileOption<T>[][] = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));

  return (
    <View style={styles.rows} accessibilityRole={multiple ? undefined : 'radiogroup'}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((option, i) => {
            const on = selected.includes(option.value);
            const tint = Tints[(r * columns + i) % Tints.length];
            return (
              <Pressable
                key={option.value}
                onPressIn={haptics.select}
                onPress={() => onPress(option.value)}
                accessibilityRole={multiple ? 'checkbox' : 'radio'}
                accessibilityLabel={option.label}
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [
                  styles.tile,
                  { minHeight },
                  wrong && styles.wrong,
                  on && styles.tileOn,
                  pressed
                    ? { transform: [{ translateY: 3 }], boxShadow: 'none' }
                    : { boxShadow: on ? `0 4px 0 ${Colors.leaf}` : `0 3px 0 ${Colors.lineShade}` },
                ]}>
                <View style={[styles.badge, { backgroundColor: tint.bg }]}>
                  <Icon name={option.icon} size={24} color={tint.ink} />
                </View>
                <Text type="tile" style={styles.center} maxFontSizeMultiplier={1.4}>
                  {option.label}
                </Text>
                {on && (
                  <Animated.View entering={soft(ZoomIn.duration(180))} style={styles.tick}>
                    <Icon name="check" size={12} strokeWidth={3.5} color={Colors.white} />
                  </Animated.View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

type ChoiceRowsProps<T extends string> = {
  options: readonly (Option<T> & { icon?: IconName })[];
  /** One value, or a list when several can be on at once. */
  selected: T | null | readonly T[];
  onPress: (value: T) => void;
  wrong?: boolean;
};

/** One choice to a line, big enough to hit without looking. */
export function ChoiceRows<T extends string>({ options, selected, onPress, wrong }: ChoiceRowsProps<T>) {
  const multiple = Array.isArray(selected);
  return (
    <View style={styles.rows} accessibilityRole={multiple ? undefined : 'radiogroup'}>
      {options.map(({ value, label, icon }, i) => {
        const on = multiple ? selected.includes(value) : value === selected;
        const tint = Tints[i % Tints.length];
        return (
          <Pressable
            key={value}
            onPressIn={haptics.select}
            onPress={() => onPress(value)}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.choice,
              wrong && styles.wrong,
              on && styles.tileOn,
              pressed
                ? { transform: [{ translateY: 3 }], boxShadow: 'none' }
                : { boxShadow: on ? `0 4px 0 ${Colors.leaf}` : `0 3px 0 ${Colors.lineShade}` },
            ]}>
            {icon && (
              <View style={[styles.badge, { backgroundColor: tint.bg }]}>
                <Icon name={icon} size={24} color={tint.ink} />
              </View>
            )}
            <Text type="strong" style={styles.fill} maxFontSizeMultiplier={1.6}>
              {label}
            </Text>
            <View style={[styles.ring, multiple && styles.square, on && styles.ringOn]}>
              {on && (
                <Animated.View entering={soft(ZoomIn.duration(180))}>
                  <Icon name="check" size={14} strokeWidth={3.5} color={Colors.white} />
                </Animated.View>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

type ChoiceChipsProps<T extends string> = {
  options: readonly Option<T>[];
  /** One value, or a list when several can be on at once. */
  selected: T | null | readonly T[];
  onPress: (value: T) => void;
  wrong?: boolean;
};

/** Short answers side by side, wrapping onto more lines when text is large. */
export function ChoiceChips<T extends string>({ options, selected, onPress, wrong }: ChoiceChipsProps<T>) {
  const multiple = Array.isArray(selected);
  return (
    <View style={styles.chips} accessibilityRole={multiple ? undefined : 'radiogroup'}>
      {options.map(({ value, label }) => {
        const on = multiple ? selected.includes(value) : value === selected;
        return (
          <Pressable
            key={value}
            onPressIn={haptics.select}
            onPress={() => onPress(value)}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.chip,
              wrong && styles.wrong,
              on && styles.chipOn,
              pressed
                ? { transform: [{ translateY: 2 }], boxShadow: 'none' }
                : { boxShadow: `0 3px 0 ${on ? Colors.leafDark : Colors.lineShade}` },
            ]}>
            <Text type="label" color={on ? 'white' : 'ink'} maxFontSizeMultiplier={1.6}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type SegmentedProps<T extends string> = {
  options: readonly Option<T>[];
  selected: T | null;
  onPress: (value: T) => void;
  wrong?: boolean;
};

/** A row of choices with a white thumb that slides to the chosen one. */
export function Segmented<T extends string>({ options, selected, onPress, wrong }: SegmentedProps<T>) {
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => option.value === selected);
  const step = width / options.length;
  const thumb = useAnimatedStyle(() => ({
    opacity: withTiming(index < 0 ? 0 : 1, { duration: 120 }),
    transform: [{ translateX: withTiming(Math.max(index, 0) * step, { duration: 200 }) }],
  }));

  return (
    <View style={[styles.segments, wrong && styles.segmentsWrong]} accessibilityRole="radiogroup">
      <View style={styles.segmentRow} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.thumb, { width: step }, thumb]} />
        {options.map((option) => (
          <Pressable
            key={option.value}
            onPressIn={haptics.select}
            onPress={() => onPress(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: option.value === selected }}
            style={styles.segment}>
            <Text type="bodyBold" style={styles.segmentLabel} maxFontSizeMultiplier={1.4}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.tile,
    backgroundColor: Colors.white,
  },
  tileOn: { borderColor: Colors.leaf, backgroundColor: Colors.selected },
  wrong: { borderColor: Colors.danger },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  tick: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.leaf,
  },
  fill: { flex: 1 },
  choice: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.tile,
    backgroundColor: Colors.white,
  },
  ring: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.secondaryLine,
    borderRadius: 13,
  },
  /** The usual sign that more than one can be picked. */
  square: { borderRadius: 8 },
  ringOn: { borderColor: Colors.leaf, backgroundColor: Colors.leaf },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, rowGap: 11 },
  chip: {
    minWidth: 62,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.pill,
    backgroundColor: Colors.white,
  },
  chipOn: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  segments: {
    padding: 3,
    borderWidth: 2,
    borderColor: Colors.sand,
    borderRadius: Radius.tile + 2,
    backgroundColor: Colors.sand,
  },
  segmentsWrong: { borderColor: Colors.danger },
  segmentRow: { flexDirection: 'row' },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: 17,
    backgroundColor: Colors.white,
    boxShadow: '0 1px 3px rgba(34, 48, 31, 0.14)',
  },
  segmentLabel: { textAlign: 'center' },
  segment: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
});
