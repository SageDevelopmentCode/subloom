import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Bud } from '@/components/art/bud';
import type { Flower } from '@/components/bench/flowers';

const Stem = Animated.createAnimatedComponent(Path);

/** The size of the drawing. It grows from the middle of the bottom edge. */
const BOX = { width: 100, height: 120 };
/** The points of the stem from the ground up, hanging and standing. The last one is where the flower sits. */
const HANGS = [50, 90, 48, 66, 58, 60, 70, 55, 77, 66, 77, 80];
const STANDS = [50, 95, 50, 80, 50, 66, 50, 58, 50, 48, 50, 40];

const between = (i: number, up: number) => {
  'worklet';
  return HANGS[i] + (STANDS[i] - HANGS[i]) * up;
};

type BendingFlowerProps = {
  flower: Flower;
  /** 1 stands, 0 hangs its head. */
  up: SharedValue<number>;
  /** 1 is a bud. */
  closed?: SharedValue<number>;
  width: number;
  /** How large the flower is, and how thick its stem, in the drawing. */
  head?: number;
  stem?: number;
};

/** One flower that can thirst, stand up again, and close. */
export function BendingFlower({ flower: { art: Art, tip, shade }, up, closed, width, head = 52, stem = 4.4 }: BendingFlowerProps) {
  const scale = width / BOX.width;
  const line = useAnimatedProps(() => {
    const p = up.get();
    const at = (i: number) => between(i, p);
    return { d: `M50 120C${at(0)} ${at(1)} ${at(2)} ${at(3)} ${at(4)} ${at(5)}S${at(8)} ${at(9)} ${at(10)} ${at(11)}` };
  });
  const place = useAnimatedStyle(() => {
    const p = up.get();
    return {
      transform: [
        { translateX: between(10, p) * scale },
        { translateY: between(11, p) * scale },
        { rotate: `${128 * (1 - p)}deg` },
        { scale: 0.84 + 0.16 * Math.min(p, 1) },
      ],
    };
  });
  const open = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(1 - (closed?.get() ?? 0), 0.01) }] }));
  const shut = useAnimatedStyle(() => ({ opacity: closed?.get() ? 1 : 0, transform: [{ scale: Math.max(closed?.get() ?? 0, 0.01) }] }));

  const size = head * scale;
  const bud = { width: size * 0.62, height: size * 0.75 };
  return (
    <View style={{ width, height: BOX.height * scale }}>
      <Svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} width={width} height={BOX.height * scale}>
        <Stem animatedProps={line} fill="none" stroke="#3F8350" strokeWidth={stem} strokeLinecap="round" />
      </Svg>
      <Animated.View style={[styles.head, place]}>
        <Animated.View style={[styles.layer, { left: -size / 2, top: -size / 2 }, open]}>
          <Art width={size} height={size} />
        </Animated.View>
        <Animated.View style={[styles.layer, { left: -bud.width / 2, top: -bud.height * 0.7 }, shut]}>
          <Bud tip={tip} shade={shade} {...bud} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A single point, so everything in it turns around the end of the stem.
  head: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  layer: { position: 'absolute' },
});
