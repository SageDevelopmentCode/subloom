import { useEffect, type ComponentType, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { CloudLeft, CloudRight, FarHill, GARDEN, MiddleHill, NearHill, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Aster, Cornflower, Poppy, Sprout, Sunflower } from '@/components/art/step-marks';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { SENT } from '@/lib/just-sent';
import { progress } from '@/lib/opening';

const HILL = '#8ABD76';
const STEM = '#3F8350';
const PETAL =
  'M0 0C9.9 -10.6 18 -25 18 -33.6C18 -44.2 9 -48 0 -48C-9 -48 -18 -44.2 -18 -33.6C-18 -25 -9.9 -10.6 0 0z';
const PINK = { back: '#E0668F', front: '#F48FB2', light: '#FBB6CD' };

/** The flowers of the first four steps, two on each side of the last one. `x` and `tall` are shares. */
const ROW: { art: ComponentType<{ width: number; height: number }>; x: number; tall: number; head: number }[] = [
  { art: Sunflower, x: 0.12, tall: 0.42, head: 58 },
  { art: Aster, x: 0.3, tall: 0.66, head: 60 },
  { art: Poppy, x: 0.7, tall: 0.62, head: 60 },
  { art: Cornflower, x: 0.88, tall: 0.4, head: 56 },
];
const BLOOM = 150;
const FALLING = 11;
/** After a slow moment on a busy phone the scene goes on from where it was, instead of skipping ahead. */
const LONGEST_FRAME = 50;
/** How long the finished picture stays when nothing moves. */
const STILL = 2400;

type SentMomentProps = { title: string; line: string; onEnd: () => void };

/**
 * The end of the sign-up. The flowers from the path at the top stand in the garden, and the last
 * sprout blooms. It covers a waiting screen that is already there, and a tap skips it.
 */
export function SentMoment({ title, line, onEnd }: SentMomentProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const clock = useSharedValue<number>(still ? SENT.leave[0] : 0);
  const end = SENT.leave[0] + SENT.leave[1];

  const ticking = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (clock.get() >= end) return;
    clock.set(Math.min(clock.get() + Math.min(timeSincePreviousFrame ?? 0, LONGEST_FRAME), end));
    if (clock.get() >= end) scheduleOnRN(onEnd);
  }, false);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${title} ${line}`);
  }, [title, line]);

  useEffect(() => {
    if (still) {
      haptics.success();
      const timer = setTimeout(onEnd, STILL);
      return () => clearTimeout(timer);
    }
    ticking.setActive(true);
    return () => ticking.setActive(false);
  }, [still, ticking, onEnd]);

  // One buzz, as the flower opens.
  useAnimatedReaction(
    () => clock.get() >= SENT.bloom[0] + 120,
    (open, before) => {
      if (open && before === false) scheduleOnRN(haptics.success);
    }
  );

  const skip = () => (still ? onEnd() : clock.set(Math.max(clock.get(), SENT.leave[0])));

  const scale = width / GARDEN.width;
  const ground = height * 0.065;
  // Roots end a little under the top of the nearest hill, which is drawn in front of them.
  const roots = ground + 58 * scale;
  const tallest = height * 0.275;
  const middle = { x: width / 2, y: height - roots - tallest };

  const lift = useAnimatedStyle(() => {
    const p = progress(clock.get(), SENT.leave);
    // Round corners only while it moves, or the screen underneath shows through them.
    const corner = 32 * Math.min(p * 8, 1);
    return {
      borderBottomLeftRadius: corner,
      borderBottomRightRadius: corner,
      transform: [{ translateY: -height * Easing.in(Easing.cubic)(p) }],
    };
  });
  const words = useAnimatedStyle(() => {
    const p = progress(clock.get(), SENT.words);
    return { opacity: Math.min(p * 1.6, 1), transform: [{ translateY: 22 * (1 - Easing.out(Easing.back(1.5))(p)) }] };
  });

  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.scene, lift]}>
      <Pressable
        onPress={skip}
        accessibilityRole="button"
        accessibilityLabel={`${title} ${line}`}
        accessibilityHint="Goes on to the next screen"
        style={StyleSheet.absoluteFill}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Piece part={CloudLeft} style={{ left: 18, top: insets.top + 14 }} />
          <Piece part={Sun} style={{ right: 26, top: insets.top + 12 }} />
          <Piece part={CloudRight} style={{ right: width * 0.1, top: height * 0.36 }} />
          <View style={[styles.earth, { height: ground + 1 }]} />
          <Svg
            viewBox={`0 100 ${GARDEN.width} 240`}
            width={width}
            height={240 * scale}
            style={[styles.hill, { bottom: ground }]}>
            {FarHill.art}
            {MiddleHill.art}
          </Svg>

          {ROW.map(({ art: Art, x, tall, head }, i) => (
            <Plant
              key={x}
              clock={clock}
              // They come up in turn, and share one moment.
              beat={[SENT.row[0] + i * 70, SENT.row[1] - 210]}
              x={width * x}
              roots={roots}
              tall={tallest * tall}
              head={head}
              leaves={54}>
              <Art width={head} height={head} />
            </Plant>
          ))}
          <Leaves clock={clock} x={middle.x} roots={roots + 16 * scale} />
          <Plant clock={clock} beat={SENT.bloom} x={middle.x} roots={roots} tall={tallest} head={BLOOM}>
            <Bloom clock={clock} />
          </Plant>

          <Svg viewBox={`0 240 ${GARDEN.width} 100`} width={width} height={100 * scale} style={[styles.hill, { bottom: ground }]}>
            {NearHill.art}
          </Svg>
          {!still && Array.from({ length: FALLING }, (_, i) => <FallingPetal key={i} clock={clock} order={i} from={middle} />)}

          <Animated.View style={[styles.words, { top: height * 0.17 }, words]}>
            <Text type="title" style={styles.title} maxFontSizeMultiplier={1.25}>
              {title}
            </Text>
            <Text type="lead" style={styles.line} maxFontSizeMultiplier={1.5}>
              {line}
            </Text>
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Piece({ part: { box, art }, style }: { part: GardenPart; style: object }) {
  return (
    <Svg viewBox={box.join(' ')} width={box[2]} height={box[3]} style={[styles.piece, style]}>
      {art}
    </Svg>
  );
}

type Clock = { clock: SharedValue<number> };
type PlantProps = Clock & {
  beat: readonly [number, number];
  x: number;
  roots: number;
  /** From the roots to the middle of the flower. */
  tall: number;
  head: number;
  /** The size of the leaves at its foot. The last flower grows out of leaves that are already there. */
  leaves?: number;
  children: ReactNode;
};

/** A flower that springs up from its roots and then sways a little. */
function Plant({ clock, beat, x, roots, tall, head, leaves, children }: PlantProps) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), beat);
    const sway = 1.6 * Math.sin(clock.get() / 430 + x);
    return {
      opacity: p === 0 ? 0 : 1,
      transform: [{ rotate: `${sway}deg` }, { scale: Easing.out(Easing.back(1.5))(p) }],
    };
  });
  return (
    <Animated.View style={[styles.plant, { left: x - head / 2, bottom: roots, width: head, height: tall + head / 2 }, style]}>
      <View style={[styles.stem, { height: tall }]} />
      {leaves && (
        <View style={styles.foot}>
          <Sprout width={leaves} height={leaves} />
        </View>
      )}
      <View style={{ width: head, height: head }}>{children}</View>
    </Animated.View>
  );
}

/** The sprout from the path, waiting to become the last flower. */
function Leaves({ clock, x, roots }: Clock & { x: number; roots: number }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: Easing.out(Easing.back(1.8))(progress(clock.get(), SENT.sprout)) }],
  }));
  return (
    <Animated.View style={[styles.sprout, { left: x - SPROUT / 2, bottom: roots }, style]}>
      <Sprout width={SPROUT} height={SPROUT} />
    </Animated.View>
  );
}

/** Two rings of petals that turn as they open. */
function Bloom({ clock }: Clock) {
  const [start, length] = SENT.bloom;
  const back = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(progress(clock.get(), [start + 60, length - 160]));
    return { transform: [{ rotate: `${-70 * (1 - p)}deg` }, { scale: 0.25 + 0.75 * p }] };
  });
  const front = useAnimatedStyle(() => {
    const p = Easing.out(Easing.back(1.6))(progress(clock.get(), [start + 160, length - 160]));
    return { transform: [{ rotate: `${60 * (1 - p)}deg` }, { scale: 0.2 + 0.8 * p }] };
  });
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, back]}>
        <Ring size={1} turn={22.5} fill={PINK.back} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, front]}>
        <Ring size={0.82} turn={0} fill={PINK.front} heart />
      </Animated.View>
    </>
  );
}

function Ring({ size, turn, fill, heart }: { size: number; turn: number; fill: string; heart?: boolean }) {
  return (
    <Svg viewBox="-50 -50 100 100" width={BLOOM} height={BLOOM}>
      {Array.from({ length: 8 }, (_, i) => (
        <Path key={i} d={PETAL} fill={fill} transform={`rotate(${turn + i * 45}) scale(${size})`} />
      ))}
      {heart && (
        <>
          <Circle r="12.5" fill="#E0A81C" />
          <Circle r="10" fill="#FFC933" />
          {Array.from({ length: 6 }, (_, i) => (
            <Circle key={i} cx={5.6 * Math.cos((i * Math.PI) / 3)} cy={5.6 * Math.sin((i * Math.PI) / 3)} r="1.2" fill="#C98A12" />
          ))}
        </>
      )}
    </Svg>
  );
}

/** Thrown up a little as the flower opens, then it floats down and fades. */
function FallingPetal({ clock, order, from }: Clock & { order: number; from: { x: number; y: number } }) {
  // Spread around the flower, with no two next to each other alike.
  const angle = (order / FALLING) * 2 * Math.PI;
  const reach = 74 + ((order * 37) % 60);
  const size = 13 + ((order * 5) % 8);
  const [start, length] = SENT.petals;
  const wait = (order * 53) % 260;
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), [start + wait, length - wait]);
    const out = Easing.out(Easing.cubic)(Math.min(p * 1.7, 1));
    return {
      opacity: p === 0 ? 0 : Math.min(1, (1 - p) * 3.2),
      transform: [
        { translateX: Math.cos(angle) * reach * out * 1.25 + 14 * Math.sin(p * 7 + order) },
        { translateY: Math.sin(angle) * reach * 0.7 * out - 34 * out + 190 * p * p },
        { rotate: `${order * 40 + 210 * p}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.piece, { left: from.x - size / 2, top: from.y - size / 2 }, style]}>
      <Svg viewBox="-18 -48 36 48" width={size} height={size * 1.33}>
        <Path d={PETAL} fill={order % 3 === 0 ? PINK.back : order % 3 === 1 ? PINK.front : PINK.light} />
      </Svg>
    </Animated.View>
  );
}

const SPROUT = 84;

const styles = StyleSheet.create({
  scene: { overflow: 'hidden', backgroundColor: Colors.sky },
  piece: { position: 'absolute' },
  hill: { position: 'absolute', left: 0 },
  earth: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: HILL },
  plant: { position: 'absolute', alignItems: 'center', transformOrigin: 'bottom' },
  stem: { position: 'absolute', bottom: 0, width: 6, borderRadius: 3, backgroundColor: STEM },
  foot: { position: 'absolute', bottom: 0 },
  sprout: { position: 'absolute', transformOrigin: 'bottom' },
  words: { position: 'absolute', left: Gutter, right: Gutter, alignItems: 'center', gap: 6 },
  title: { fontSize: 38, lineHeight: 46, letterSpacing: -1, textAlign: 'center' },
  line: { textAlign: 'center' },
});
