import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Hues, Radius, type Hue } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useLargeText } from '@/lib/use-large-text';

type Tile = { icon: IconName; hue: Hue; label: string; to: Href };

/** What else a school does with its bench. `order` is off until there are two to put in order. */
export function BenchTiles({ order, going }: { order: boolean; going: number }) {
  const largeText = useLargeText();
  const tiles: Tile[] = [
    { icon: 'addPerson', hue: 'green', label: 'Add someone', to: '/bench/add' },
    ...(order ? [{ icon: 'order', hue: 'teal', label: 'Call order', to: '/bench/order' } as const] : []),
    ...(going > 0 ? [{ icon: 'clock', hue: 'gold', label: `In progress (${going})`, to: '/bench/progress' } as const] : []),
  ];
  return (
    <View style={[styles.row, largeText && styles.stacked]}>
      {tiles.map(({ icon, hue, label, to }) => {
        const { bg, edge, ink } = Hues[hue];
        return (
          <Pressable
            key={icon}
            onPressIn={haptics.press}
            onPress={() => router.push(to)}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.tile, largeText ? styles.wide : styles.square, { backgroundColor: bg }, pressed ? styles.down : { boxShadow: `0 3px 0 ${edge}` }]}>
            <Icon name={icon} size={27} color={ink} />
            <Text type="tile" style={[!largeText && styles.center, { color: ink }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  stacked: { flexDirection: 'column' },
  tile: { alignItems: 'center', gap: 9, padding: 10, borderRadius: Radius.tile },
  square: { flex: 1, minHeight: 92, justifyContent: 'center' },
  wide: { minHeight: 62, flexDirection: 'row', paddingHorizontal: 18 },
  down: { transform: [{ translateY: 2 }] },
});
