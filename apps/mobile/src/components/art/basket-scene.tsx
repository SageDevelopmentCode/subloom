// The basket and the hills are from the V3 Garden art design (Pay 3). The flowers, the visitors and what moves are drawn by hand to match.
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { Basket, BASKET_FULL, BASKET_RATIO, LANDS } from '@/components/art/basket';
import { Bee, BeeWings } from '@/components/art/bee';
import { BendingFlower } from '@/components/art/bending-flower';
import { ButterflyBody, ButterflyWings } from '@/components/art/butterfly';
import { FallingPetal } from '@/components/art/petals';
import { CloudLeft, CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the words, the basket that is set down, its visitor, and the petals. */
export const PAID = {
  words: [100, 460],
  basket: [280, 520],
  amount: [520, 520],
  visitor: [1500, 1150],
  petals: [1750, 1500],
  length: 3250,
} as const satisfies Record<string, Beat | number>;

const FIRST = 720;
const EACH = 130;
const DROP = 520;

/** How many are new, how many are in it, and when each new one drops. The last has landed before the visitor comes. */
export function fruitBeats(paid: number, before: number): { fruit: number; beats: Beat[] } {
  const fresh = Math.min(Math.max(paid, 1), BASKET_FULL);
  const fruit = Math.min(Math.max(before + paid, fresh), BASKET_FULL);
  return { fruit, beats: Array.from({ length: fresh }, (_, i) => [FIRST + i * EACH, DROP]) };
}
/** One buzz, as the last fruit lands. */
export const buzzAt = (beats: readonly Beat[]) => Math.round((beats.at(-1)?.[0] ?? FIRST) + DROP * LANDS);

export const PAID_BOX = { width: 402, height: 330 } as const;
export const PAID_SKY = '#FFECB3';
export const PAID_GROUND = '#9DBE72';

const BASKET = { x: 201, foot: 296, width: 190 };
const FLOWERS = [
  { x: 38, foot: 276, width: 66 },
  { x: 82, foot: 290, width: 84 },
  { x: 320, foot: 290, width: 84 },
  { x: 364, foot: 276, width: 66 },
];
const FALLING = 12;

type PaidSceneProps = {
  clock: SharedValue<number>;
  width: number;
  fruit: number;
  beats: readonly Beat[];
  /** A bee for the school, a butterfly for the sub. */
  visitor: 'bee' | 'butterfly';
  /** Whose flowers stand beside it, from left to right. */
  places: readonly number[];
  still: boolean;
};

/** A basket of fruit in the garden. It is set down, fills up, and someone comes to look. */
export function PaidScene({ clock, width, fruit, beats, visitor, places, still }: PaidSceneProps) {
  const scale = width / PAID_BOX.width;
  const size = { width: PAID_BOX.width * scale, height: PAID_BOX.height * scale };
  const standing = useDerivedValue(() => 1);
  const height = BASKET.width / BASKET_RATIO;
  const setDown = useAnimatedStyle(() => {
    const p = Easing.out(Easing.back(1.25))(progress(clock.get(), PAID.basket));
    return { opacity: Math.min(progress(clock.get(), PAID.basket) * 4, 1), transform: [{ translateY: -46 * scale * (1 - p) }, { scale: 0.86 + 0.14 * p }] };
  });
  const glow = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(progress(clock.get(), [FIRST, 1100]));
    return { opacity: p, transform: [{ scale: 0.6 + 0.4 * p }] };
  });
  const top = { x: BASKET.x * scale, y: (BASKET.foot - height * 0.72) * scale };
  const light = 280 * scale;
  return (
    <View style={{ width, height: size.height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.piece, { left: 40 * scale, top: 6 * scale }]}>
        <Drawing part={Sun} width={78 * scale} />
      </View>
      <View style={[styles.piece, styles.haze, { left: 288 * scale, top: 14 * scale }]}>
        <Drawing part={CloudRight} width={64 * scale} />
      </View>
      <View style={[styles.piece, styles.haze, { left: 166 * scale, top: 0 }]}>
        <Drawing part={CloudLeft} width={52 * scale} />
      </View>
      {/* A hair wider than the screen, so rounding leaves no line of sky at its sides. */}
      <Svg viewBox={`0 0 ${PAID_BOX.width} ${PAID_BOX.height}`} width={size.width + 2} height={size.height} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 186Q96 134 206 170T402 152V330H0z" fill="#E3D27E" />
        <Path d="M0 216Q124 180 246 208T402 198V330H0z" fill="#BFCB79" />
        <Path d="M0 246Q120 224 230 238T402 236V330H0z" fill={PAID_GROUND} />
      </Svg>
      <Animated.View style={[styles.piece, { left: top.x - light / 2, top: top.y - light / 2 }, glow]}>
        <Svg viewBox="-115 -115 230 230" width={light} height={light}>
          <Circle r="112" fill="#FFF8DF" opacity="0.3" />
          <Circle r="84" fill="#FFF8DF" opacity="0.4" />
        </Svg>
      </Animated.View>
      {FLOWERS.map((spot, i) => (
        <View key={spot.x} style={[styles.piece, { left: (spot.x - spot.width / 2) * scale, top: (spot.foot - spot.width * 1.2) * scale }]}>
          <BendingFlower flower={flowerOf(places[i % places.length] ?? i)} up={standing} width={spot.width * scale} head={56} stem={5} />
          <View style={[styles.leaves, { left: spot.width * 0.3 * scale }]}>
            <Sprout width={spot.width * 0.4 * scale} height={spot.width * 0.4 * scale} />
          </View>
        </View>
      ))}
      <Svg viewBox={`0 0 ${PAID_BOX.width} ${PAID_BOX.height}`} width={size.width} height={size.height} style={styles.shade}>
        <Ellipse cx={BASKET.x} cy={BASKET.foot - 1} rx="84" ry="9" fill="#7FA359" opacity="0.7" />
      </Svg>
      <Animated.View style={[styles.piece, styles.stands, { left: (BASKET.x - BASKET.width / 2) * scale, top: (BASKET.foot - height) * scale }, setDown]}>
        <Basket width={BASKET.width * scale} fruit={fruit} clock={clock} beats={beats} />
      </Animated.View>
      <Visitor clock={clock} scale={scale} kind={visitor} />
      {!still && Array.from({ length: FALLING }, (_, i) => <FallingPetal key={i} clock={clock} beat={PAID.petals} order={i} of={FALLING} from={top} spread={1} />)}
    </View>
  );
}

/** Flies in from the right with a dip, and rests on the handle. */
function Visitor({ clock, scale, kind }: { clock: SharedValue<number>; scale: number; kind: 'bee' | 'butterfly' }) {
  const wide = (kind === 'bee' ? 54 : 50) * scale;
  const tall = wide * (kind === 'bee' ? 0.75 : 0.853);
  // The top of the handle.
  const at = { x: BASKET.x * scale, y: (BASKET.foot - BASKET.width / BASKET_RATIO + 34) * scale };
  const body = useAnimatedStyle(() => {
    const p = progress(clock.get(), PAID.visitor);
    const left = 1 - Easing.out(Easing.quad)(p);
    return {
      opacity: p === 0 ? 0 : 1,
      transform: [
        { translateX: 250 * scale * left },
        { translateY: -70 * scale * Math.sin(left * Math.PI * 1.5) * Math.min(1, left * 3) },
        { rotate: `${-14 * Math.sin(left * Math.PI * 1.5)}deg` },
        { scaleX: kind === 'bee' ? -1 : 1 },
      ],
    };
  });
  const wings = useAnimatedStyle(() => {
    const p = progress(clock.get(), PAID.visitor);
    // They beat on the way, and come to rest with it.
    const beat = p < 1 ? (1 + Math.sin(clock.get() / (kind === 'bee' ? 17 : 38))) / 2 : 0;
    return { transform: kind === 'bee' ? [{ scaleY: 1 - 0.55 * beat }] : [{ scaleX: 1 - 0.6 * beat }] };
  });
  return (
    <Animated.View style={[styles.piece, { left: at.x - wide / 2, top: at.y - tall, width: wide, height: tall }, body]}>
      {kind === 'bee' ? (
        <>
          <Animated.View style={[styles.piece, styles.stands, { left: wide * 0.12, top: -wide * 0.2 }, wings]}>
            <BeeWings width={wide * 0.62} height={wide * 0.44} />
          </Animated.View>
          <Bee width={wide} height={tall} />
        </>
      ) : (
        <>
          <Animated.View style={[styles.piece, wings]}>
            <ButterflyWings width={wide} height={tall} />
          </Animated.View>
          <ButterflyBody width={wide} height={tall} />
        </>
      )}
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
  shade: { position: 'absolute', left: 0, top: 0 },
  haze: { opacity: 0.85 },
  stands: { transformOrigin: 'bottom' },
  leaves: { position: 'absolute', bottom: -2 },
});
