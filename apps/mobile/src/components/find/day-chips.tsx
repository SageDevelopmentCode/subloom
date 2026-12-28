import { Pressable, StyleSheet, View } from 'react-native';

import { ChoiceChips } from '@/components/ui/choices';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { toggle } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';
import { DAYS, type Day } from '@/lib/week';

type DayChipsProps = {
  selected: readonly Day[];
  onChange: (days: Day[]) => void;
  /** Days that can't be picked, because the sub isn't free. */
  off?: readonly Day[];
};

/** Monday to Friday on one line. Any number can be on. */
export function DayChips({ selected, onChange, off = [] }: DayChipsProps) {
  if (useLargeText()) {
    const options = DAYS.filter(({ value }) => !off.includes(value)).map(({ value, name }) => ({ value, label: name }));
    return <ChoiceChips options={options} selected={selected} onPress={(day) => onChange(toggle(selected, day))} />;
  }
  return (
    <View style={styles.row}>
      {DAYS.map(({ value, short, name }) => {
        const on = selected.includes(value);
        const disabled = off.includes(value);
        return (
          <Pressable
            key={value}
            disabled={disabled}
            onPressIn={haptics.select}
            onPress={() => onChange(toggle(selected, value))}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="checkbox"
            accessibilityLabel={disabled ? `${name}, not free` : name}
            accessibilityState={{ checked: on, disabled }}
            style={({ pressed }) => [
              styles.chip,
              on && styles.on,
              disabled ? styles.off : pressed ? styles.pressed : { boxShadow: `0 3px 0 ${on ? Colors.leafDark : Colors.lineShade}` },
            ]}>
            <Text type="label" style={{ color: on ? Colors.white : disabled ? Colors.idleInk : Colors.ink }} maxFontSizeMultiplier={1.2}>
              {short}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingBottom: 3 },
  chip: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.line,
    borderRadius: Radius.pill,
    backgroundColor: Colors.white,
  },
  on: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  pressed: { transform: [{ translateY: 2 }] },
  off: { borderStyle: 'dashed', backgroundColor: 'transparent' },
});
