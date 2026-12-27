import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type Tab<T extends string> = {
  value: T;
  label: string;
  /** Says what needs them there, and shows a dot. */
  alert?: string | null;
};
type TabsProps<T extends string> = { tabs: readonly Tab<T>[]; selected: T; onSelect: (value: T) => void };

const PAD = 4;

/** Two or three parts of one screen. The white pill slides to the one that is open. */
export function Tabs<T extends string>({ tabs, selected, onSelect }: TabsProps<T>) {
  const [width, setWidth] = useState(0);
  const each = (width - PAD * 2) / tabs.length;
  const at = tabs.findIndex((tab) => tab.value === selected);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(at * each, { duration: 220, easing: Easing.out(Easing.cubic) }) }] }));

  return (
    <View style={styles.track} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <Animated.View style={[styles.pill, { width: each }, pill]} />}
      {tabs.map(({ value, label, alert }) => {
        const on = value === selected;
        return (
          <Pressable
            key={value}
            onPressIn={on ? undefined : haptics.select}
            onPress={() => onSelect(value)}
            accessibilityRole="tab"
            accessibilityLabel={alert ? `${label}, ${alert}` : label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.tab, pressed && !on && { opacity: 0.55 }]}>
            <Text type="label" style={{ color: on ? Colors.leafDark : Colors.muted }} numberOfLines={1} maxFontSizeMultiplier={1.25}>
              {label}
            </Text>
            {alert && <View style={styles.dot} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: PAD, borderRadius: Radius.pill, backgroundColor: Colors.sand },
  pill: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
    borderRadius: Radius.pill,
    backgroundColor: Colors.white,
    boxShadow: `0 2px 0 ${Colors.pillLine}`,
  },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.danger },
});
