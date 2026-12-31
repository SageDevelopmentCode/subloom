// Drawn by hand to match the V3 Garden art design: a small bed of flowers that closes for a rest, and opens again.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { FallingPetal } from '@/components/art/petals';
import { CloudLeft, CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { FLOWERS, type Flower } from '@/components/bench/flowers';
import { Colors } from '@/constants/theme';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the middle one opens, then the others from the inside out. */
export const BACK = { open: [500, 900], next: 170, petals: [1100, 1850], words: [250, 460], length: 3100 } as const satisfies Record<string, Beat | number>;

export const RESTING_BOX = { width: 402, height: 250 } as const;
export const RESTING_GROUND = '#A3CC8C';

const BED = [
  { x: 66, foot: 218, width: 74, flower: 3 },
  { x: 132, foot: 226, width: 86, flower: 1 },
  { x: 201, foot: 234, width: 150, flower: 0 },
  { x: 270, foot: 226, width: 86, flower: 2 },
  { x: 336, foot: 218, width: 74, flower: 3 },
];
const MIDDLE = 2;
const FALLING = 9;

type SceneProps = { width: number; /** Runs through `BACK`. At 0 every flower is closed. */ clock: SharedValue<number>; /** Closes the middle one by itself, from 0 open to 1. */ shut?: SharedValue<number>; petals?: boolean };

/** Five flowers on a hill. They are closed, or open one after another. */
export function RestingScene({ width, clock, shut, petals = false }: SceneProps) {
  const scale = width / RESTING_BOX.width;
  return (
    <View style={{ width, height: RESTING_BOX.height * scale }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Piece part={CloudLeft} left={22} top={22} scale={scale} />
      <Piece part={CloudRight} left={246} top={50} scale={scale * 0.8} />
      <Piece part={Sun} left={306} top={2} scale={scale * 0.8} />
      {/* A hair wider than the screen, so rounding leaves no line of sky at its sides. */}
      <Svg viewBox={`0 0 ${RESTING_BOX.width} ${RESTING_BOX.height}`} width={width + 2} height={RESTING_BOX.height * scale} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 176Q104 132 214 164T402 150V250H0z" fill="#C9E2BC" />
        <Path d="M0 206Q118 176 214 196T402 190V250H0z" fill={RESTING_GROUND} />
      </Svg>
      {BED.map(({ x, foot, width: wide, flower }, i) => (
        <View key={x} style={[styles.piece, { left: (x - wide / 2) * scale, top: (foot - wide * 1.2) * scale }]}>
          <Rests flower={FLOWERS[flower]} clock={clock} order={Math.abs(i - MIDDLE)} shut={i === MIDDLE ? shut : undefined} width={wide * scale} />
          <View style={[styles.leaves, { left: wide * 0.29 * scale }]}>
            <Sprout width={wide * 0.42 * scale} height={wide * 0.42 * scale} />
          </View>
        </View>
      ))}
      {petals &&
        Array.from({ length: FALLING }, (_, i) => (
          <FallingPetal key={i} clock={clock} beat={BACK.petals} order={i} of={FALLING} from={{ x: BED[MIDDLE].x * scale, y: (BED[MIDDLE].foot - 120) * scale }} spread={0.85} />
        ))}
    </View>
  );
}

type RestsProps = { flower: Flower; clock: SharedValue<number>; order: number; shut?: SharedValue<number>; width: number };

function Rests({ flower, clock, order, shut, width }: RestsProps) {
  const opened = useDerivedValue(() => Easing.out(Easing.back(1.5))(progress(clock.get(), [BACK.open[0] + order * BACK.next, BACK.open[1]])));
  const closed = useDerivedValue(() => (shut ? shut.get() : 1 - opened.get()));
  // It leans a little while it rests.
  const up = useDerivedValue(() => 1 - 0.16 * Math.min(Math.max(closed.get(), 0), 1));
  return <BendingFlower flower={flower} up={up} closed={closed} width={width} head={56} stem={4.6} />;
}

/** The top of a calm page. The flower in the middle closes once, slowly, and stays that way. */
export function RestingHero({ closes = false }: { closes?: boolean }) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const clock = useSharedValue(0);
  const shut = useSharedValue(closes && !still ? 0 : 1);
  useEffect(() => {
    if (closes) shut.set(still ? 1 : withDelay(700, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.cubic) })));
  }, [closes, still, shut]);
  return (
    <View style={[styles.hero, { height: insets.top + HERO }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View style={styles.bottom}>
          <RestingScene width={Math.min(width, 440)} clock={clock} shut={shut} />
        </Animated.View>
      )}
    </View>
  );
}

const HERO = 168;

function Piece({ part: { box, art }, left, top, scale }: { part: GardenPart; left: number; top: number; scale: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={box[2] * scale} height={box[3] * scale} style={[styles.piece, { left, top }]}>
      {art}
    </Svg>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  hills: { position: 'absolute', left: -1, top: 0 },
  leaves: { position: 'absolute', bottom: -2 },
  hero: { overflow: 'hidden', marginBottom: 18, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: Colors.sky },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
});
