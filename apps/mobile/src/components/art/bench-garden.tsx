// The bench, the hills and the pots are from the V3 Garden art design (see `BenchScene`), taken apart so they can move.
import { useFocusEffect } from 'expo-router';
import { Fragment, useCallback, type ComponentType, type PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect, type SvgProps } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { CloudLeft, CloudRight, type GardenPart } from '@/components/art/splash-scene';
import { Aster, Cornflower, Poppy, Sprout } from '@/components/art/step-marks';
import { WelcomeSign } from '@/components/art/welcome-sign';
import { FLOWERS, type Flower } from '@/components/bench/flowers';
import { Butterfly } from '@/components/profile/butterfly';
import { Colors } from '@/constants/theme';
import type { Standing } from '@/lib/bench';
import { useBreeze, wave } from '@/lib/breeze';
import { useStanding } from '@/lib/use-standing';

type Art = ComponentType<{ width: number; height: number }>;

/** The size of the drawing. Every place below is in it. */
const DRAWN = { width: 362, height: 212 };
const SEAT = 165;
/** One for each sub, from left to right, in the order of their flowers everywhere else. */
const POTS: { x: number; tall: number; side: string; shade: string; rim: string }[] = [
  { x: 123, tall: 41, side: '#7FB0DE', shade: '#5C8FC2', rim: '#A5CBEE' },
  { x: 163, tall: 33, side: '#E07F5C', shade: '#C4633F', rim: '#EE9C7B' },
  { x: 203, tall: 38, side: '#B79ADB', shade: '#9576C0', rim: '#D0B9EC' },
  { x: 243, tall: 31, side: '#F0C460', shade: '#D39F37', rim: '#FBDE98' },
];
const HEAD = 31;
const POT = { width: 30.2, height: 25.5 };
/** The flowers in the grass, which are always there. */
const WILD: { flower: Art; x: number; foot: number; tall: number; head: number }[] = [
  { flower: Poppy, x: 46, foot: 204, tall: 50, head: 27 },
  { flower: Aster, x: 312, foot: 205, tall: 42, head: 22 },
  { flower: Cornflower, x: 336, foot: 207, tall: 27, head: 17 },
];

/** Where the sign stands, in the place of the two flowers on the right. */
const SIGN = { x: 312, foot: 207, width: 58 };

/** Over the red flower on the left, well away from the bench. */
const PERCH = WILD.slice(0, 1).map(({ x, foot, tall, head }) => ({ x: x + 2, y: foot - tall - head / 2 - 2 }));

/** How much of it shows under what is written on it. */
const HEIGHT = 178;

/**
 * The top of the bench page. Each sub on the bench has a flower growing in a pot: closed while they are paused,
 * and hanging its head once their check ran out. A sign stands beside the bench while subs can find the school. The next pot holds a sapling, and the ones after it are empty. The butterfly keeps to the grass, so it never points at a pot.
 */
export function BenchGarden({ subs, sign, children }: PropsWithChildren<{ subs: readonly Standing[]; sign: boolean }>) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scale = width / DRAWN.width;
  const clock = useBreeze();
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: 18 * wave(clock.get(), 2) }] }));
  const far = useAnimatedStyle(() => ({ transform: [{ translateX: -13 * wave(clock.get(), 3, 0.2) }] }));

  return (
    <View style={[styles.sky, { paddingTop: insets.top }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View renderToHardwareTextureAndroid style={[styles.piece, { left: width * 0.52, top: insets.top + 50 }, near]}>
          <Cloud part={CloudLeft} width={72} />
        </Animated.View>
        <Animated.View renderToHardwareTextureAndroid style={[styles.piece, { left: width * 0.06, top: insets.top + 92 }, far]}>
          <Cloud part={CloudRight} width={50} />
        </Animated.View>
        <View style={[styles.scene, { width, height: DRAWN.height * scale }]}>
          <Bench width={width} height={DRAWN.height * scale} style={styles.piece} />
          {POTS.map((pot, i) => (
            <Fragment key={pot.x}>
              <Plant
                x={pot.x}
                tall={pot.tall}
                foot={SEAT - POT.height + 3}
                head={HEAD}
                bends={{ flower: FLOWERS[i], how: subs[i] ?? 'ready' }}
                grows={i < subs.length ? 'flower' : i === subs.length ? 'sapling' : 'nothing'}
                order={i}
                scale={scale}
                clock={clock}
              />
              <Pot {...pot} scale={scale} />
            </Fragment>
          ))}
          <Sign up={sign} scale={scale} />
          {WILD.map((plant, i) => (
            <Plant key={plant.x} {...plant} grows={sign && plant.x > SIGN.x - SIGN.width ? 'nothing' : 'flower'} order={i + 1} scale={scale} clock={clock} leafy />
          ))}
          <Butterfly clock={clock} tops={PERCH.map((spot) => ({ x: spot.x * scale, y: spot.y * scale }))} at={0} />
        </View>
      </View>
      {children}
      <View style={{ height: HEIGHT }} />
    </View>
  );
}

/** It comes up when someone is looking, like everything else that is new here. */
function Sign({ up, scale }: { up: boolean; scale: number }) {
  const still = useReducedMotion();
  const target = up ? 1 : 0;
  const stands = useSharedValue(target);
  useFocusEffect(
    useCallback(() => {
      if (stands.get() === target) return;
      stands.set(still ? target : withDelay(450, withTiming(target, { duration: 700, easing: Easing.out(Easing.back(1.6)) })));
    }, [stands, target, still])
  );
  const style = useAnimatedStyle(() => ({ opacity: stands.get() < 0.02 ? 0 : 1, transform: [{ scale: Math.max(stands.get(), 0.01) }] }));
  return (
    <Animated.View style={[styles.sign, { left: (SIGN.x - SIGN.width / 2) * scale, bottom: (DRAWN.height - SIGN.foot) * scale }, style]}>
      <WelcomeSign width={SIGN.width * scale} />
    </Animated.View>
  );
}

function Cloud({ part: { box, art }, width }: { part: GardenPart; width: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={width} height={(width * box[3]) / box[2]}>
      {art}
    </Svg>
  );
}

type PlantProps = {
  /** One of these two: a plain flower in the grass, or the flower of a sub, which shows how they are doing. */
  flower?: Art;
  bends?: { flower: Flower; how: Standing };
  x: number;
  /** Where it comes out of the ground or the pot. */
  foot: number;
  tall: number;
  head: number;
  /** What stands in it now. When that changes, it grows. */
  grows: 'flower' | 'sapling' | 'nothing';
  order: number;
  scale: number;
  clock: SharedValue<number>;
  leafy?: boolean;
};

/** It sways in the breeze. A new flower waits until someone is looking, then grows out of its sprout. */
function Plant({ flower: Plain, bends, x, foot, tall, head, grows, order, scale, clock, leafy = false }: PlantProps) {
  const still = useReducedMotion();
  const open = grows === 'flower' ? 1 : 0;
  const up = grows === 'nothing' ? 0 : 1;
  const grown = useSharedValue(open);
  const leafed = useSharedValue(up);
  useFocusEffect(
    useCallback(() => {
      const grow = (value: SharedValue<number>, target: number, wait: number) => {
        if (value.get() === target) return;
        value.set(still ? target : withDelay(wait, withTiming(target, { duration: 900, easing: Easing.out(Easing.back(1.4)) })));
      };
      grow(grown, open, 450);
      // The next sapling comes up once the flower before it is out.
      grow(leafed, up, 1300);
    }, [grown, leafed, open, up, still])
  );
  const sway = useAnimatedStyle(() => {
    const t = clock.get();
    // The breeze reaches one plant after another, and comes and goes.
    return { transform: [{ rotate: `${3.4 * wave(t, 10, -order * 0.13) * (0.8 + 0.2 * wave(t, 3, -order * 0.04))}deg` }] };
  });
  const flower = useAnimatedStyle(() => ({ opacity: grown.get() < 0.02 ? 0 : 1, transform: [{ scale: Math.max(grown.get(), 0.01) }] }));
  const sprout = useAnimatedStyle(() => ({ opacity: leafed.get() < 0.02 ? 0 : 1, transform: [{ scale: Math.max(leafed.get(), 0.01) }] }));

  const box = (head + 8) * scale;
  const size = head * scale;
  const leaves = (leafy ? 23 : 25) * scale;
  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[styles.plant, { left: x * scale - box / 2, top: (foot - tall - head / 2 - 4) * scale, width: box, height: (tall + head / 2 + 4) * scale }, sway]}>
      <Animated.View style={[styles.stand, flower]}>
        {bends && <PotFlower {...bends} tall={tall * scale} size={size} />}
        {Plain && (
          <>
            <View style={{ width: 3 * scale, height: tall * scale, borderRadius: 2 * scale, backgroundColor: '#3F8350' }} />
            <View style={{ position: 'absolute', bottom: tall * scale - size / 2 }}>
              <Plain width={size} height={size} />
            </View>
          </>
        )}
      </Animated.View>
      <Animated.View style={[styles.sprout, sprout]}>
        <Sprout width={leaves} height={leaves} />
      </Animated.View>
    </Animated.View>
  );
}

/** How far up a standing flower sits in `BendingFlower`, as a share of its width. */
const REACH = 0.8;

function PotFlower({ flower, how, tall, size }: { flower: Flower; how: Standing; tall: number; size: number }) {
  const { up, closed } = useStanding(how, 450);
  const width = tall / REACH;
  return (
    <View style={{ position: 'absolute', bottom: 0 }}>
      <BendingFlower flower={flower} up={up} closed={closed} width={width} head={(size / width) * 100} stem={7} />
    </View>
  );
}

function Pot({ x, side, shade, rim, scale }: { x: number; side: string; shade: string; rim: string; scale: number }) {
  return (
    <Svg
      viewBox="0 0 30.2 25.5"
      width={POT.width * scale}
      height={POT.height * scale}
      style={{ position: 'absolute', left: (x - POT.width / 2) * scale, top: (SEAT - POT.height) * scale }}>
      <Path d="M2.3 4.6L5.8 25.5H24.4L27.9 4.6z" fill={side} />
      <Path d="M18.6 4.6V25.5H24.4L27.9 4.6z" fill={shade} opacity="0.8" />
      <Rect width="30.2" height="7.5" rx="2.9" fill={rim} />
    </Svg>
  );
}

const METAL = { fill: 'none', stroke: '#4B5B4C', strokeWidth: 5.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const LEG = { ...METAL, stroke: '#3B493D', strokeWidth: 4.5 } as const;

/** The hills with an empty bench on them. */
function Bench(props: SvgProps) {
  return (
    <Svg viewBox="0 0 362 212" {...props}>
      <Path d="M0 171Q90 130 200 159T402 146V212H0z" fill="#EFE0A6" />
      <Path d="M0 190Q130 161 262 184T402 178V212H0z" fill="#C6D08A" />
      <Path d="M0 202Q110 188 236 200T402 199V212H0z" fill="#9DBE72" />
      <Path d="M111.4 202V123.6" {...METAL} />
      <Path d="M114.8 202L121.5 172.9" {...LEG} />
      <Path d="M248.1 202V123.6" {...METAL} />
      <Path d="M251.4 202L258.2 172.9" {...LEG} />
      <Rect x="98" y="125.8" width="170.2" height="11.2" rx="4.5" fill="#D79A5B" />
      <Rect x="98" y="133.7" width="170.2" height="3.4" rx="1.7" fill="#B87A40" />
      <Rect x="104.7" y="127.5" width="68.1" height="2" rx="1.1" fill="#EBBB82" />
      <Rect x="98" y="140.4" width="170.2" height="11.2" rx="4.5" fill="#D79A5B" />
      <Rect x="98" y="148.2" width="170.2" height="3.4" rx="1.7" fill="#B87A40" />
      <Rect x="104.7" y="142.1" width="68.1" height="2" rx="1.1" fill="#EBBB82" />
      <Rect x="93.5" y="165" width="179.2" height="11.2" rx="4.5" fill="#E0A868" />
      <Rect x="93.5" y="172.9" width="179.2" height="5.6" rx="2.8" fill="#B87A40" />
      <Path d="M96.9 168.4V150.5H107" {...METAL} />
      <Path d="M259.3 168.4V150.5H269.4" {...METAL} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  sky: { overflow: 'hidden', marginBottom: 20, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: Colors.sky },
  piece: { position: 'absolute' },
  scene: { position: 'absolute', left: 0, bottom: 0 },
  plant: { position: 'absolute', alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
  sign: { position: 'absolute', transformOrigin: 'bottom' },
  sprout: { transformOrigin: 'bottom' },
  stand: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
});
