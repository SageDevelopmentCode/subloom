// Drawn by hand to match the V3 Garden art design: a bee that brings the news from flower to flower.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Bee, BeeWings } from '@/components/art/bee';
import { BendingFlower } from '@/components/art/bending-flower';
import { CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { Colors, Radius } from '@/constants/theme';

const BOX = { width: 340, height: 150 };
/** In milliseconds: how long it flies to the next one, and how long it stays there. */
const FLY = 430;
const STAY = 170;
/** More than this is too much for one picture. */
const MOST = 4;
const WIDE = 74;
const FOOT = 140;
/** Where its feet are on a flower. */
const TOP = FOOT - WIDE * 1.2 + 14;
const BEE = 40;

/** One flower for each sub who heard it, by their place on the bench. The bee goes past all of them, once. */
export function EveryoneKnows({ places }: { places: readonly number[] }) {
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const shown = places.slice(0, MOST);
  const spots = shown.map((_, i) => (BOX.width / (shown.length + 1)) * (i + 1));
  const legs = shown.length + 1;
  const length = legs * FLY + shown.length * STAY;
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!still) clock.set(withDelay(450, withTiming(length, { duration: length, easing: Easing.linear })));
  }, [still, clock, length]);
  const scale = width / BOX.width;
  return (
    <View style={styles.sky} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width > 0 && (
        <View style={{ height: BOX.height * scale }} pointerEvents="none">
          <Piece part={Sun} left={22} top={12} width={48} scale={scale} />
          <Piece part={CloudRight} left={250} top={18} width={52} scale={scale} />
          <Svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} width={width + 2} height={BOX.height * scale} preserveAspectRatio="none" style={styles.hills}>
            <Path d="M0 108Q90 80 190 104T340 94V150H0z" fill="#C9E2BC" />
            <Path d="M0 128Q100 110 190 122T340 118V150H0z" fill="#A3CC8C" />
          </Svg>
          {shown.map((place, i) => (
            <Hears key={i} clock={clock} at={(i + 1) * FLY + i * STAY} place={place} left={spots[i]} scale={scale} />
          ))}
          <Flying clock={clock} spots={spots} scale={scale} still={still} />
        </View>
      )}
    </View>
  );
}

/** It nods when the bee lands on it. */
function Hears({ clock, at, place, left, scale }: { clock: SharedValue<number>; at: number; place: number; left: number; scale: number }) {
  const up = useDerivedValue(() => {
    const p = Math.min(Math.max((clock.get() - at) / 620, 0), 1);
    return 1 - 0.13 * Math.sin(p * Math.PI * 2) * (1 - p);
  });
  return (
    <View style={[styles.piece, { left: (left - WIDE / 2) * scale, top: (FOOT - WIDE * 1.2) * scale }]}>
      <BendingFlower flower={flowerOf(place)} up={up} width={WIDE * scale} head={56} stem={4.8} />
      <View style={[styles.leaves, { left: WIDE * 0.29 * scale }]}>
        <Sprout width={WIDE * 0.42 * scale} height={WIDE * 0.42 * scale} />
      </View>
    </View>
  );
}

function Flying({ clock, spots, scale, still }: { clock: SharedValue<number>; spots: readonly number[]; scale: number; still: boolean }) {
  const body = useAnimatedStyle(() => {
    const last = spots.length;
    // In from the left, over every flower, and away on the right. Without motion it sits on the last one.
    const at = still ? last * (FLY + STAY) - 1 : clock.get();
    const leg = Math.min(Math.floor(at / (FLY + STAY)), last);
    const p = Easing.inOut(Easing.quad)(Math.min((at - leg * (FLY + STAY)) / FLY, 1));
    const from = leg === 0 ? { x: -BEE, y: 40 } : { x: spots[leg - 1], y: TOP };
    const to = leg === last ? { x: BOX.width + BEE, y: 14 } : { x: spots[leg], y: TOP };
    const flies = p > 0 && p < 1;
    return {
      transform: [
        { translateX: (from.x + (to.x - from.x) * p - BEE / 2) * scale },
        { translateY: (from.y + (to.y - from.y) * p - 26 * Math.sin(p * Math.PI) - BEE * 0.75) * scale },
        { rotate: flies ? `${-10 + 14 * p}deg` : '0deg' },
      ],
    };
  });
  const wings = useAnimatedStyle(() => ({ transform: [{ rotate: `${still ? 0 : 15 * Math.sin(clock.get() / 17)}deg` }] }));
  const size = BEE * scale;
  return (
    <Animated.View style={[styles.piece, { width: size, height: size * 0.75 }, body]}>
      <Animated.View style={[styles.wings, { left: size * 0.12, top: -size * 0.2, width: size * 0.62, height: size * 0.44 }, wings]}>
        <BeeWings width="100%" height="100%" />
      </Animated.View>
      <Bee width={size} height={size * 0.75} />
    </Animated.View>
  );
}

function Piece({ part: { box, art }, left, top, width, scale }: { part: GardenPart; left: number; top: number; width: number; scale: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={width * scale} height={((width * box[3]) / box[2]) * scale} style={[styles.piece, { left: left * scale, top: top * scale }]}>
      {art}
    </Svg>
  );
}

const styles = StyleSheet.create({
  sky: { minHeight: 120, overflow: 'hidden', borderWidth: 1.5, borderColor: Colors.skyEdge, borderRadius: Radius.card, backgroundColor: Colors.sky },
  piece: { position: 'absolute', left: 0, top: 0 },
  hills: { position: 'absolute', left: -1, top: 0 },
  leaves: { position: 'absolute', bottom: -2 },
  wings: { position: 'absolute', transformOrigin: 'bottom' },
});
