// Drawn by hand to match the V3 Garden art design, with its can, sun and clouds: a bud that was just watered.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { CloudLeft, CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { CAN_RATIO, Drop, WateringCan } from '@/components/art/watering-can';
import { flowerOf } from '@/components/bench/flowers';
import { Colors } from '@/constants/theme';
import { progress } from '@/lib/opening';

const LENGTH = 2900;
/** When the can tips, how long the water runs, and when the bud looks up. */
const TIPS = [200, 420] as const;
const RUNS = [520, 1300] as const;
const LOOKS_UP = [1100, 1100] as const;
export const HERO = 168;
export const BOX = { width: 402, height: 200 };
const DROPS = 7;

/** The top of a page where someone waits. The bud is watered once, and then it stands there and rests. */
export function WateredBud({ waters }: { /** They just sent it. */ waters: boolean }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [plays] = useState(waters && !still);
  const clock = useSharedValue(plays ? 0 : LENGTH);
  useEffect(() => {
    if (plays) clock.set(withDelay(420, withTiming(LENGTH, { duration: LENGTH, easing: Easing.linear })));
  }, [plays, clock]);

  const scale = Math.min(width, 440) / BOX.width;
  const closed = useDerivedValue(() => 1);
  const up = useDerivedValue(() => 0.62 + 0.38 * Easing.out(Easing.back(1.6))(progress(clock.get(), LOOKS_UP)));
  const can = useAnimatedStyle(() => {
    const tip = Easing.inOut(Easing.quad)(progress(clock.get(), TIPS)) - Easing.inOut(Easing.quad)(progress(clock.get(), [RUNS[0] + RUNS[1], 420]));
    return { transform: [{ rotate: `${-17 * tip}deg` }] };
  });
  return (
    <View style={[styles.hero, { height: insets.top + HERO }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width > 0 && (
        <View style={[styles.bottom, { width: BOX.width * scale, height: BOX.height * scale }]}>
          <Piece part={Sun} left={86} top={40} scale={scale} />
          <Piece part={CloudLeft} left={196} top={26} scale={scale * 0.85} />
          <Piece part={CloudRight} left={322} top={20} scale={scale * 0.85} />
          <Hills width={width} scale={scale} />
          <View style={[styles.piece, { left: (168 - 62) * scale, top: (184 - 62 * 2.4) * scale }]}>
            <BendingFlower flower={flowerOf(1)} up={up} closed={closed} width={124 * scale} head={56} stem={4.6} />
            <View style={[styles.leaves, { left: 38 * scale }]}>
              <Sprout width={48 * scale} height={48 * scale} />
            </View>
          </View>
          {plays && Array.from({ length: DROPS }, (_, i) => <Falls key={i} clock={clock} order={i} scale={scale} />)}
          <Animated.View style={[styles.piece, styles.can, { left: 232 * scale, top: 62 * scale }, can]}>
            <WateringCan width={118 * scale} height={(118 / CAN_RATIO) * scale} />
          </Animated.View>
        </View>
      )}
    </View>
  );
}

function Falls({ clock, order, scale }: { clock: SharedValue<number>; order: number; scale: number }) {
  const start = RUNS[0] + (order * RUNS[1]) / (DROPS + 1);
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), [start, 460]);
    return { opacity: p === 0 || p === 1 ? 0 : 1, transform: [{ translateX: -26 * p * scale }, { translateY: 74 * p * p * scale }] };
  });
  return (
    <Animated.View style={[styles.piece, { left: (226 - (order % 3) * 7) * scale, top: (100 + (order % 2) * 6) * scale }, style]}>
      <Drop width={9 * scale} height={11 * scale} />
    </Animated.View>
  );
}

/** The ground of a small scene. A hair wider than the screen, so rounding leaves no line of sky at its sides. */
export function Hills({ width, scale }: { width: number; scale: number }) {
  return (
    <Svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} width={width + 2} height={BOX.height * scale} preserveAspectRatio="none" style={[styles.piece, { left: (BOX.width * scale - width) / 2 - 1 }]}>
      <Path d="M0 150Q90 116 206 140T402 128V200H0z" fill="#BFDDB4" />
      <Path d="M0 168Q130 144 262 162T402 156V200H0z" fill="#A3CC8C" />
      <Path d="M0 184Q110 172 236 180T402 180V200H0z" fill="#8ABD76" />
    </Svg>
  );
}

export function Piece({ part: { box, art }, left, top, scale }: { part: GardenPart; left: number; top: number; scale: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={box[2] * scale} height={box[3] * scale} style={[styles.piece, { left: left * scale, top: top * scale }]}>
      {art}
    </Svg>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  hero: { overflow: 'hidden', alignItems: 'center', marginBottom: 18, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: Colors.sky },
  bottom: { position: 'absolute', bottom: 0 },
  leaves: { position: 'absolute', bottom: -2 },
  can: { transformOrigin: 'right bottom' },
});
