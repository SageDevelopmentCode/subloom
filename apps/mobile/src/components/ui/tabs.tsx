import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type Tab<T extends string> = { value: T; label: string };
type TabsProps<T extends string> = { tabs: readonly Tab<T>[]; selected: T; onSelect: (value: T) => void };

/** Two or three parts of one screen. A line slides under the one that is open. */
export function Tabs<T extends string>({ tabs, selected, onSelect }: TabsProps<T>) {
  const [width, setWidth] = useState(0);
  const each = width / tabs.length;
  const at = tabs.findIndex((tab) => tab.value === selected);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(at * each, { duration: 220, easing: Easing.out(Easing.cubic) }) }] }));

  return (
    <View style={styles.track} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View style={[styles.line, { width: each }, line]}>
          <View style={styles.ink} />
        </Animated.View>
      )}
      {tabs.map(({ value, label }) => {
        const on = value === selected;
        return (
          <Pressable
            key={value}
            onPressIn={on ? undefined : haptics.select}
            onPress={() => onSelect(value)}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.tab, pressed && !on && { opacity: 0.55 }]}>
            <Text type="label" style={{ color: on ? Colors.ink : Colors.muted }} numberOfLines={1} maxFontSizeMultiplier={1.25}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderBottomWidth: 1.5, borderBottomColor: Colors.line },
  line: { position: 'absolute', left: 0, bottom: -1.5, alignItems: 'center' },
  ink: { width: 64, height: 3, borderRadius: 2, backgroundColor: Colors.leaf },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
});
