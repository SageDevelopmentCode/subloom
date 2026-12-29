import { StyleSheet, View } from 'react-native';

import { BendingFlower } from '@/components/art/bending-flower';
import type { Flower } from '@/components/bench/flowers';
import { Colors } from '@/constants/theme';
import type { Standing } from '@/lib/bench';
import { useStanding } from '@/lib/use-standing';

/** Someone's own flower in a circle. It closes while they are paused or on a break and hangs its head once their check ran out. */
export function StandingFlower({ flower, how, size = 112 }: { flower: Flower; how: Standing; size?: number }) {
  const { up, closed } = useStanding(how);
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, borderColor: flower.edge, backgroundColor: flower.soft }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.inside, { borderRadius: size / 2 }]}>
        <BendingFlower flower={flower} up={up} closed={closed} width={size * 0.73} head={66} stem={5.5} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderWidth: 2.5, padding: 3, boxShadow: `0 3px 0 ${Colors.lineShade}` },
  // The stem comes up from the edge of the circle.
  inside: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
});
