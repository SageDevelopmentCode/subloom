// Drawn by hand to match the V3 Garden art design: one flower that hung its head, and stands up again.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { FallingPetal, PETAL } from '@/components/art/petals';
import { CloudLeft, CloudRight, Sun } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { BOX, HERO, Hills, Piece } from '@/components/art/watered-bud';
import { flowerOf } from '@/components/bench/flowers';
import { Stars } from '@/components/ui/stars';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { progress } from '@/lib/opening';

/** In milliseconds: a dry petal lets go, the flower stands up, and then the new stars are there. */
export const STANDS = { dry: [250, 1000], up: [800, 1150], petals: [1500, 1300], stars: [1650, 480], length: 2900 } as const;
/** Lets the screen finish coming in first. */
const SETTLE = 420;
const FALLING = 6;
const FLOWER = { width: 132, foot: 186 };

type BentFlowerProps = {
  /** `up`: it stands up again. `rests`: a still picture, for a review that stays. */
  mood: 'up' | 'rests';
  /** Only the first time. After that it just stands there. */
  plays?: boolean;
  /** The new stars, beside it. Null under three reviews. */
  stars?: number | null;
};

/** The top of the page with our answer about a review. A tap goes to the finished picture. */
export function BentFlower({ mood, plays = false, stars = null }: BentFlowerProps) {
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  // Decided once, as it opens.
  const [moves] = useState(plays && !still);
  const clock = useSharedValue<number>(moves ? 0 : STANDS.length);
  useEffect(() => {
    if (moves) clock.set(withDelay(SETTLE, withTiming(STANDS.length, { duration: STANDS.length, easing: Easing.linear })));
  }, [moves, clock]);

  const scale = Math.min(width, 440) / BOX.width;
  const shows = stars !== null && mood === 'up';
  const x = shows ? 128 : 201;
  const up = useDerivedValue(() => (mood === 'rests' ? 0.8 : 0.12 + 0.88 * Easing.out(Easing.back(1.7))(progress(clock.get(), STANDS.up))));
  const pop = useAnimatedStyle(() => {
    const p = progress(clock.get(), STANDS.stars);
    return { opacity: Math.min(p * 2, 1), transform: [{ scale: 0.6 + 0.4 * Easing.out(Easing.back(1.8))(p) }] };
  });
  const dry = useAnimatedStyle(() => {
    const p = progress(clock.get(), STANDS.dry);
    return { opacity: p === 0 ? 0 : Math.min(1, (1 - p) * 4), transform: [{ translateX: 16 * Math.sin(p * 6) * scale }, { translateY: 66 * p * p * scale }, { rotate: `${150 + 120 * p}deg` }] };
  });

  return (
    <Pressable
      accessible={false}
      onPress={() => clock.set(STANDS.length)}
      style={[styles.hero, { height: insets.top + HERO }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {width > 0 && (
        <View style={[styles.bottom, { width: BOX.width * scale, height: BOX.height * scale }]} pointerEvents="none">
          <Piece part={Sun} left={shows ? 196 : 86} top={shows ? 8 : 40} scale={scale * 0.9} />
          <Piece part={CloudLeft} left={22} top={34} scale={scale * 0.8} />
          <Piece part={CloudRight} left={300} top={16} scale={scale * 0.85} />
          <Hills width={width} scale={scale} />
          <View style={[styles.piece, { left: (x - FLOWER.width / 2) * scale, top: (FLOWER.foot - FLOWER.width * 1.2) * scale }]}>
            <BendingFlower flower={flowerOf(2)} up={up} width={FLOWER.width * scale} head={56} stem={4.6} />
            <View style={[styles.leaves, { left: FLOWER.width * 0.3 * scale }]}>
              <Sprout width={FLOWER.width * 0.4 * scale} height={FLOWER.width * 0.4 * scale} />
            </View>
          </View>
          {moves && (
            <Animated.View style={[styles.piece, { left: (x + 30) * scale, top: 112 * scale }, dry]}>
              <Svg viewBox="-18 -48 36 48" width={12 * scale} height={16 * scale}>
                <Path d={PETAL} fill="#C08A5A" />
              </Svg>
            </Animated.View>
          )}
          {moves && Array.from({ length: FALLING }, (_, i) => <FallingPetal key={i} clock={clock} beat={STANDS.petals} order={i} of={FALLING} from={{ x: x * scale, y: 76 * scale }} spread={0.5} />)}
          {shows && (
            <View style={[styles.piece, styles.spot, { left: 210 * scale, width: 180 * scale, top: 62 * scale }]}>
              <Animated.View style={[styles.stars, pop]}>
                <Text type="title" maxFontSizeMultiplier={1.2} style={styles.number}>
                  {stars.toFixed(1)}
                </Text>
                <Stars count={stars} size={20} />
              </Animated.View>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  hero: { overflow: 'hidden', alignItems: 'center', marginBottom: 18, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: Colors.sky },
  bottom: { position: 'absolute', bottom: 0 },
  leaves: { position: 'absolute', bottom: -2 },
  spot: { alignItems: 'center' },
  stars: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Colors.white, boxShadow: `0 3px 0 ${Colors.skyEdge}` },
  number: { fontSize: 32, lineHeight: 38 },
});
