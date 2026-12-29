// The schoolhouse, sun and clouds are from the V3 Garden art design. The hills and what moves are drawn by hand to match.
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { FallingPetal } from '@/components/art/petals';
import { Bell, CloudLeft, CloudRight, School, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { FLOWERS, flowerOf } from '@/components/bench/flowers';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the sun comes up, the empty spot blooms, and the bell rings. */
export const COVERED = {
  sun: [0, 1300],
  flower: [850, 760],
  bell: [1500, 1700],
  words: [350, 460],
  petals: [1450, 1850],
  length: 3400,
} as const satisfies Record<string, Beat | number>;

export const COVERED_BOX = { width: 402, height: 350 } as const;
export const COVERED_GROUND = '#8ABD76';

const HOUSE = { x: 201, foot: 236, scale: 1.02 };
/** A bed of four in front of the school. The new one goes in the spot that was empty. */
const BED = [
  { x: 74, foot: 300, width: 74 },
  { x: 137, foot: 306, width: 70 },
  { x: 201, foot: 312, width: 118 },
  { x: 265, foot: 306, width: 70 },
  { x: 328, foot: 300, width: 74 },
];
const NEW = 2;
const FALLING = 9;

type Scene = { clock: SharedValue<number>; width: number; /** Their place on the bench, which decides their flower. */ place: number; still: boolean };

/** Morning over the school. The spot that was empty fills with the flower of whoever is coming. */
export function CoveredScene({ clock, width, place, still }: Scene) {
  const scale = width / COVERED_BOX.width;
  const standing = useDerivedValue(() => 1);
  const up = useDerivedValue(() => 0.25 + 0.75 * Easing.out(Easing.back(1.8))(progress(clock.get(), COVERED.flower)));
  const closed = useDerivedValue(() => 1 - Easing.out(Easing.back(1.5))(progress(clock.get(), [COVERED.flower[0] + 260, COVERED.flower[1] - 260])));
  const grown = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(Easing.out(Easing.back(1.4))(progress(clock.get(), COVERED.flower)), 0.01) }] }));
  const rising = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(progress(clock.get(), COVERED.sun));
    return { transform: [{ translateY: 168 * scale * (1 - p) }, { scale: 0.86 + 0.14 * p }] };
  });
  const light = useAnimatedStyle(() => ({ opacity: Easing.out(Easing.quad)(progress(clock.get(), COVERED.sun)) }));
  // Their own flower is the new one. The others are the rest of the bench.
  const others = FLOWERS.filter((flower) => flower !== flowerOf(place));
  const house = HOUSE.scale * scale;
  const [hx, hy, hw, hh] = School.box;
  const size = { width: COVERED_BOX.width * scale, height: COVERED_BOX.height * scale };
  return (
    <View style={{ width, height: size.height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.piece, { left: 268 * scale, top: -4 * scale }, light]}>
        <Svg viewBox="0 0 150 150" width={150 * scale} height={150 * scale} style={{ marginLeft: -20 * scale, marginTop: -20 * scale }}>
          <Ellipse cx="75" cy="75" rx="74" ry="74" fill="#FFF3C9" opacity="0.65" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.piece, { left: 276 * scale, top: 4 * scale, width: 94 * scale, height: 94 * scale }, rising]}>
        <Drawing part={Sun} />
      </Animated.View>
      <Piece part={CloudLeft} left={24} top={26} scale={scale} />
      <Piece part={CloudRight} left={118} top={2} scale={scale * 0.8} />
      {/* A hair wider than the screen, so rounding leaves no line of sky at its sides. */}
      <Svg viewBox={`0 0 ${COVERED_BOX.width} ${COVERED_BOX.height}`} width={size.width + 2} height={size.height} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 196Q104 138 214 184T402 166V350H0z" fill="#BFDDB4" />
        <Path d="M0 232Q110 196 214 218T402 208V350H0z" fill="#A3CC8C" />
      </Svg>
      <View style={[styles.piece, { left: HOUSE.x * scale - (203.4 - hx) * house, top: HOUSE.foot * scale - (242 - hy) * house, width: hw * house, height: hh * house }]}>
        <Drawing part={School} />
        <Ringing clock={clock} house={house} />
      </View>
      <Svg viewBox={`0 0 ${COVERED_BOX.width} ${COVERED_BOX.height}`} width={size.width + 2} height={size.height} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 246Q120 226 214 236T402 234V350H0z" fill={COVERED_GROUND} />
        <Path d="M190 236C186 262 150 280 138 350H264C252 280 216 262 212 236z" fill="#EADFB4" opacity="0.75" />
        <Ellipse cx="201" cy="312" rx="42" ry="9" fill="#A4754A" />
        <Ellipse cx="201" cy="310" rx="36" ry="6" fill="#BE8C5C" />
      </Svg>
      {BED.map(({ x, foot, width: wide }, i) => {
        const isNew = i === NEW;
        const flower = isNew ? flowerOf(place) : others[(i > NEW ? i - 1 : i) % others.length];
        return (
          <Animated.View key={x} style={[styles.piece, styles.plant, { left: (x - wide / 2) * scale, top: (foot - wide * 1.2) * scale }, isNew && grown]}>
            <BendingFlower flower={flower} up={isNew ? up : standing} closed={isNew ? closed : undefined} width={wide * scale} head={isNew ? 60 : 54} stem={isNew ? 4.6 : 5} />
            <View style={[styles.leaves, { left: (wide / 2 - wide * 0.2) * scale }]}>
              <Sprout width={wide * 0.4 * scale} height={wide * 0.4 * scale} />
            </View>
          </Animated.View>
        );
      })}
      {!still &&
        Array.from({ length: FALLING }, (_, i) => (
          <FallingPetal key={i} clock={clock} beat={COVERED.petals} order={i} of={FALLING} from={{ x: BED[NEW].x * scale, y: (BED[NEW].foot - 96) * scale }} spread={0.85} />
        ))}
    </View>
  );
}

/** The bell hangs from its top, inside the school. */
function Ringing({ clock, house }: { clock: SharedValue<number>; house: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), COVERED.bell);
    return { transform: [{ rotate: `${36 * Math.sin(p * 9 * Math.PI) * (1 - p)}deg` }] };
  });
  const [x, y, width, height] = Bell.box;
  return (
    <Animated.View style={[styles.piece, styles.bell, { left: (x - School.box[0]) * house, top: (y - School.box[1]) * house, width: width * house, height: height * house }, style]}>
      <Drawing part={Bell} />
    </Animated.View>
  );
}

function Drawing({ part: { box, art } }: { part: GardenPart }) {
  return (
    <Svg viewBox={box.join(' ')} width="100%" height="100%">
      {art}
    </Svg>
  );
}

function Piece({ part, left, top, scale }: { part: GardenPart; left: number; top: number; scale: number }) {
  return (
    <View style={[styles.piece, { left: left * scale, top: top * scale, width: part.box[2] * scale, height: part.box[3] * scale }]}>
      <Drawing part={part} />
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  hills: { position: 'absolute', left: -1, top: 0 },
  plant: { transformOrigin: 'bottom' },
  leaves: { position: 'absolute', bottom: -2 },
  bell: { transformOrigin: '50% 17%' },
});
