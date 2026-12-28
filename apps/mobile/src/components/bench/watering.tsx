import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { CardGarden } from '@/components/art/card-garden';
import { PetalBurst } from '@/components/art/petals';
import { Sprout } from '@/components/art/step-marks';
import { CAN_RATIO, Drop, WateringCan } from '@/components/art/watering-can';
import type { Flower } from '@/components/bench/flowers';
import { Gutter, MaxFormWidth, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { progress } from '@/lib/opening';

/** In milliseconds: the can comes in, tips over, pours, and leaves while the flower stands up. */
const COMES = [250, 420] as const;
const TIPS = [560, 260] as const;
const POURS = [740, 620] as const;
const STANDS = [980, 760] as const;
const GOES = [1420, 420] as const;
const LENGTH = 1900;
/** The flower is up. */
const UP = 1400;

const HEIGHT = 236;
const FLOWER = 124;
const POT = { width: 58, height: 49 };
const LEAVES = 46;
const CAN = 112;
const DROPS = [0, 1, 2, 3, 4, 5, 6];

type WateringProps = { flower: Flower; /** It hangs all the way when the check had run out. */ thirsty: boolean; /** Said aloud when the flower is up. */ said: string };

/** A renewed check: the flower drinks and stands up again. It plays once and ends as a picture. A tap goes to the end. */
export function Watering({ flower, thirsty, said }: WateringProps) {
  const still = useReducedMotion();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, MaxFormWidth) - Gutter * 2;
  const clock = useSharedValue(still ? LENGTH : 0);
  const [up, setUp] = useState(false);

  useEffect(() => {
    if (up) return;
    if (!still) clock.set(withTiming(LENGTH, { duration: LENGTH, easing: Easing.linear }));
    const timer = setTimeout(
      () => {
        setUp(true);
        haptics.success();
        AccessibilityInfo.announceForAccessibility(said);
      },
      still ? 300 : UP
    );
    return () => clearTimeout(timer);
  }, [clock, still, said, up]);

  function skip() {
    if (up) return;
    clock.set(LENGTH);
    setUp(true);
    haptics.success();
    AccessibilityInfo.announceForAccessibility(said);
  }

  const from = thirsty ? 0 : 0.55;
  const stands = useDerivedValue(() => from + (1 - from) * Easing.out(Easing.back(1.9))(progress(clock.get(), STANDS)));
  const can = useAnimatedStyle(() => {
    const t = clock.get();
    const near = Easing.out(Easing.cubic)(progress(t, COMES));
    const gone = Easing.in(Easing.cubic)(progress(t, GOES));
    const tipped = Easing.inOut(Easing.quad)(progress(t, TIPS)) - Easing.inOut(Easing.quad)(progress(t, GOES));
    return {
      opacity: Math.min(near * 2, 1) * (1 - gone),
      transform: [{ translateX: 90 * (1 - near) + 70 * gone }, { translateY: -26 * (1 - near) - 20 * gone }, { rotate: `${-27 * tipped}deg` }],
    };
  });

  const middle = width * 0.42;
  return (
    <Pressable onPress={skip} disabled={up || still} accessible={false} style={styles.sky}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CardGarden width="100%" height="100%" />
        <View style={[styles.piece, { left: middle - FLOWER / 2, bottom: 20 + POT.height - 5 }]}>
          <BendingFlower flower={flower} up={stands} width={FLOWER} head={50} />
        </View>
        <View style={[styles.piece, { left: middle - LEAVES / 2, bottom: 20 + POT.height - 6 }]}>
          <Sprout width={LEAVES} height={LEAVES} />
        </View>
        <Svg viewBox="0 0 30.2 25.5" {...POT} style={[styles.piece, { left: middle - POT.width / 2, bottom: 20 }]}>
          <Path d="M2.3 4.6L5.8 25.5H24.4L27.9 4.6z" fill="#E07F5C" />
          <Path d="M18.6 4.6V25.5H24.4L27.9 4.6z" fill="#C4633F" opacity="0.8" />
          <Rect width="30.2" height="7.5" rx="2.9" fill="#EE9C7B" />
        </Svg>
        {!still && DROPS.map((order) => <Falling key={order} clock={clock} order={order} x={middle + 20} />)}
        <Animated.View style={[styles.piece, styles.can, { left: middle + 22 }, can]}>
          <WateringCan width={CAN} height={CAN / CAN_RATIO} />
        </Animated.View>
        {up && !still && <PetalBurst count={8} spread={0.55} from={{ x: middle, y: 72 }} />}
      </View>
    </Pressable>
  );
}

/** One drop after another, from the can to the pot. */
function Falling({ clock, order, x }: { clock: SharedValue<number>; order: number; x: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), [POURS[0] + order * 62, 330]);
    return { opacity: p === 0 || p === 1 ? 0 : 1, transform: [{ translateX: -16 * p }, { translateY: 92 * p * p }, { scale: 0.7 + 0.3 * p }] };
  });
  return (
    <Animated.View style={[styles.piece, { left: x + ((order * 7) % 15) - 6, top: 84 }, style]}>
      <Drop width={8} height={10} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sky: { height: HEIGHT, overflow: 'hidden', borderRadius: Radius.big, backgroundColor: '#C3E4F6' },
  piece: { position: 'absolute' },
  // It tips over the end the water comes out of.
  can: { top: 26, transformOrigin: '10% 60%' },
});
