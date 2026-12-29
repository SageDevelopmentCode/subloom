// The clouds, sun and hills are from the V3 Garden art design. The row and what moves are drawn by hand to match.
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { FallingPetal } from '@/components/art/petals';
import { CloudLeft, CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the words, the sprout, the flower that opens on it, and its petals. */
export const ROW = {
  words: [100, 460],
  sprout: [450, 480],
  flower: [980, 860],
  petals: [1560, 1700],
  buzz: 1420,
  length: 3300,
} as const satisfies Record<string, Beat | number>;

export const ROW_BOX = { width: 402, height: 340 } as const;
export const ROW_GROUND = '#8ABD76';
/** The late sky, when the day is over. */
export const ROW_SKY = '#FCEBC4';

/** Where the last days stand, the newest in the middle of the picture. The ones before it go back up the hill. */
const SPOTS = [
  { x: 201, foot: 298, width: 128 },
  { x: 107, foot: 292, width: 84 },
  { x: 295, foot: 292, width: 84 },
  { x: 38, foot: 283, width: 66 },
  { x: 364, foot: 283, width: 66 },
];
/** On a big day the hill behind the row blooms too, from the middle out. */
const HILL = [
  { x: 170, y: 238, size: 19 },
  { x: 234, y: 240, size: 20 },
  { x: 146, y: 218, size: 16 },
  { x: 260, y: 214, size: 17 },
  { x: 72, y: 234, size: 20 },
  { x: 330, y: 230, size: 20 },
  { x: 80, y: 206, size: 15 },
  { x: 322, y: 203, size: 15 },
  { x: 10, y: 214, size: 16 },
  { x: 394, y: 212, size: 16 },
];

type RowSceneProps = { clock: SharedValue<number>; width: number; /** Days they have worked, with this one. */ count: number; /** The full bloom. */ big: boolean; still: boolean };

/** Late sun over the sub's own row. Each day they worked is a flower, and today's grows while they look. */
export function RowScene({ clock, width, count, big, still }: RowSceneProps) {
  const scale = width / ROW_BOX.width;
  const size = { width: ROW_BOX.width * scale, height: ROW_BOX.height * scale };
  const falling = big ? 16 : 8;
  const petals = { x: SPOTS[0].x * scale, y: (SPOTS[0].foot - (big ? 128 : 104)) * scale };
  return (
    <View style={{ width, height: size.height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.piece, { left: 44 * scale, top: 30 * scale }]}>
        <Drawing part={Sun} width={86 * scale} />
      </View>
      <View style={[styles.piece, styles.haze, { left: 262 * scale, top: 22 * scale }]}>
        <Drawing part={CloudRight} width={66 * scale} />
      </View>
      <View style={[styles.piece, styles.haze, { left: 150 * scale, top: 2 * scale }]}>
        <Drawing part={CloudLeft} width={56 * scale} />
      </View>
      {/* A hair wider than the screen, so rounding leaves no line of sky at its sides. */}
      <Svg viewBox={`0 0 ${ROW_BOX.width} ${ROW_BOX.height}`} width={size.width + 2} height={size.height} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 176Q110 130 220 172T402 150V340H0z" fill="#CFDDA6" />
        <Path d="M0 210Q120 180 226 202T402 192V340H0z" fill="#AECD8B" />
        <Path d="M0 238Q130 220 220 230T402 228V340H0z" fill={ROW_GROUND} />
        {/* One furrow, with a small mound for each day. */}
        <Path d="M-12 278Q201 318 414 278" fill="none" stroke="#A4754A" strokeWidth="17" />
        <Path d="M-12 275Q201 315 414 275" fill="none" stroke="#BE8C5C" strokeWidth="10" />
        <Ellipse cx={SPOTS[0].x} cy={SPOTS[0].foot + 1} rx="48" ry="11" fill="#A4754A" />
        <Ellipse cx={SPOTS[0].x} cy={SPOTS[0].foot - 1} rx="41" ry="8" fill="#BE8C5C" />
      </Svg>
      {big && <Glow clock={clock} scale={scale} at={{ x: petals.x, y: petals.y }} />}
      {big && HILL.map((spot, i) => <Small key={spot.x} clock={clock} scale={scale} spot={spot} order={i} />)}
      {SPOTS.map((spot, i) => i > 0 && i < count && <Before key={spot.x} spot={spot} scale={scale} order={count - 1 - i} />)}
      <Newest clock={clock} scale={scale} order={count - 1} big={big} />
      {!still && Array.from({ length: falling }, (_, i) => <FallingPetal key={i} clock={clock} beat={ROW.petals} order={i} of={falling} from={petals} spread={big ? 1.1 : 0.8} />)}
    </View>
  );
}

type Spot = (typeof SPOTS)[number];
const placed = ({ x, foot, width }: Spot, scale: number) => ({ left: (x - width / 2) * scale, top: (foot - width * 1.2) * scale });

/** A day from before. It stands there, and nothing about it moves. */
function Before({ spot, scale, order }: { spot: Spot; scale: number; order: number }) {
  const standing = useDerivedValue(() => 1);
  return (
    <View style={[styles.piece, placed(spot, scale)]}>
      <BendingFlower flower={flowerOf(order)} up={standing} width={spot.width * scale} head={56} stem={5} />
      <Leaves spot={spot} scale={scale} />
    </View>
  );
}

function Leaves({ spot: { width }, scale }: { spot: Spot; scale: number }) {
  return (
    <View style={[styles.leaves, { left: width * 0.3 * scale }]}>
      <Sprout width={width * 0.4 * scale} height={width * 0.4 * scale} />
    </View>
  );
}

function Newest({ clock, scale, order, big }: { clock: SharedValue<number>; scale: number; order: number; big: boolean }) {
  const spot = big ? { ...SPOTS[0], width: SPOTS[0].width * 1.18 } : SPOTS[0];
  const up = useDerivedValue(() => 0.35 + 0.65 * Easing.out(Easing.back(1.7))(progress(clock.get(), ROW.flower)));
  const closed = useDerivedValue(() => 1 - Easing.out(Easing.back(1.5))(progress(clock.get(), [ROW.flower[0] + 320, ROW.flower[1] - 320])));
  const grown = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(Easing.out(Easing.back(1.3))(progress(clock.get(), ROW.flower)), 0.01) }] }));
  const sprout = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(Easing.out(Easing.back(2))(progress(clock.get(), ROW.sprout)), 0.01) }] }));
  return (
    <View style={[styles.piece, placed(spot, scale)]}>
      <Animated.View style={[styles.plant, grown]}>
        <BendingFlower flower={flowerOf(order)} up={up} closed={closed} width={spot.width * scale} head={62} stem={4.4} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.plant, sprout]}>
        <Leaves spot={spot} scale={scale} />
      </Animated.View>
    </View>
  );
}

/** One of the small flowers on the hill. */
function Small({ clock, scale, spot: { x, y, size }, order }: { clock: SharedValue<number>; scale: number; spot: (typeof HILL)[number]; order: number }) {
  const { art: Flower } = flowerOf(order + 1);
  const wide = size * scale;
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(Easing.out(Easing.back(2.2))(progress(clock.get(), [ROW.petals[0] + Math.floor(order / 2) * 110, 420])), 0.01) }] }));
  return (
    <Animated.View style={[styles.piece, { left: x * scale - wide / 2, top: y * scale - wide / 2 }, style]}>
      <Flower width={wide} height={wide} />
    </Animated.View>
  );
}

/** Soft light behind a flower that is one of the big ones. */
function Glow({ clock, scale, at }: { clock: SharedValue<number>; scale: number; at: { x: number; y: number } }) {
  const size = 230 * scale;
  const style = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(progress(clock.get(), [ROW.flower[0] + 200, 900]));
    return { opacity: p, transform: [{ scale: 0.5 + 0.5 * p }] };
  });
  return (
    <Animated.View style={[styles.piece, { left: at.x - size / 2, top: at.y - size / 2 }, style]}>
      <Svg viewBox="-115 -115 230 230" width={size} height={size}>
        <Circle r="112" fill="#FFF3C4" opacity="0.3" />
        <Circle r="86" fill="#FFF3C4" opacity="0.4" />
        <Circle r="62" fill="#FFF8DF" opacity="0.55" />
      </Svg>
    </Animated.View>
  );
}

function Drawing({ part: { box, art }, width }: { part: GardenPart; width: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={width} height={(width * box[3]) / box[2]}>
      {art}
    </Svg>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  hills: { position: 'absolute', left: -1, top: 0 },
  haze: { opacity: 0.85 },
  plant: { transformOrigin: 'bottom' },
  leaves: { position: 'absolute', bottom: -2 },
});
