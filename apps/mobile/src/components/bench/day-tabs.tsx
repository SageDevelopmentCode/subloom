import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { DAYS, type Day } from '@/lib/week';

type DayTabsProps = { selected: Day; /** Days with something that is not saved yet. */ changed: readonly Day[]; onSelect: (day: Day) => void };

/** Monday to Friday, one at a time. */
export function DayTabs({ selected, changed, onSelect }: DayTabsProps) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {DAYS.map(({ value, short, name }) => {
        const on = value === selected;
        return (
          <Pressable
            key={value}
            onPressIn={on ? undefined : haptics.select}
            onPress={() => onSelect(value)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="tab"
            accessibilityLabel={changed.includes(value) ? `${name}, changed` : name}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.tab, on && styles.on, pressed && !on ? styles.pressed : { boxShadow: `0 3px 0 ${on ? Colors.leafDark : Colors.lineShade}` }]}>
            <Text type="label" style={{ color: on ? Colors.white : Colors.ink }} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {short}
            </Text>
            {changed.includes(value) && <View style={styles.dot} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingBottom: 3 },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.line, borderRadius: Radius.pill, backgroundColor: Colors.white },
  on: { borderColor: Colors.leafDark, backgroundColor: Colors.leaf },
  pressed: { transform: [{ translateY: 2 }] },
  dot: { position: 'absolute', top: -3, right: 3, width: 12, height: 12, borderWidth: 2, borderColor: Colors.cream, borderRadius: 6, backgroundColor: Colors.gold },
});
