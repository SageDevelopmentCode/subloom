import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Bee, BeeWings } from '@/components/art/bee';
import * as Garden from '@/components/art/splash-scene';
import { Wordmark } from '@/components/art/wordmark';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { flightAt, OPENINGS, progress, type Beat } from '@/lib/opening';

const FLOWER = 180;
/** Points on screen for each unit in the logo drawing, which is 120 across. */
const UNIT = FLOWER / 120;
const PETAL =
  'M0 0C9.9 -10.6 18 -25 18 -33.6C18 -44.2 9 -48 0 -48C-9 -48 -18 -44.2 -18 -33.6C-18 -25 -9.9 -10.6 0 0z';
const PETAL_SIZE = { width: 36 * UNIT, height: 48 * UNIT };
const GOLD = '#FFC02E';
const GREEN_TURNS = [0, 120, 180, 240, 300];
/** The gold petal leans this far, and starts from (68.5, 55) in the logo. Its tip is what the bee holds. */
const GOLD_TURN = 60;
const TIP = {
  x: (68.5 + 48 * Math.sin((GOLD_TURN * Math.PI) / 180)) * UNIT,
  y: (55 - 48 * Math.cos((GOLD_TURN * Math.PI) / 180)) * UNIT,
};
const BEE = { width: 68, height: 51 };
const LOOP = 40;
const LONGEST_FRAME = 50;

type OpeningSceneProps = {
  /** The whole story, or only the logo over a garden that is already there. */
  version: keyof typeof OPENINGS;
  playing: boolean;
  /** Called when it is over. */
  onEnd: () => void;
};

/**
 * Morning in the garden: the school wakes up, the flowers open, and a bee brings the logo its last
 * petal. Everything follows one clock. `entering` animations can stop halfway when the screen is
 * drawn again, which happens here as soon as the session loads.
 */
export function OpeningScene({ version, playing, onEnd }: OpeningSceneProps) {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const beats = OPENINGS[version];
  const clock = useSharedValue(still ? beats.length : 0);
  const breeze = useSharedValue(still ? 0 : -1);

  // Phones are busy as an app opens and can miss many frames in a row. The clock only counts time that
  // was shown, so the scene waits instead of skipping ahead.
  const ticking = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (clock.value >= beats.length) return;
    clock.value = Math.min(clock.value + Math.min(timeSincePreviousFrame ?? 0, LONGEST_FRAME), beats.length);
    if (clock.value >= beats.length) scheduleOnRN(onEnd);
  }, false);

  useEffect(() => {
    if (!playing) return;
    if (still) {
      const timer = setTimeout(onEnd, 500);
      return () => clearTimeout(timer);
    }
    ticking.setActive(true);
    breeze.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => ticking.setActive(false);
  }, [playing, still, ticking, breeze, onEnd]);

  // A light tap as the bee sets the petal down.
  useAnimatedReaction(
    () => clock.value >= beats.click[0],
    (landed, before) => {
      if (landed && before === false && version === 'full') scheduleOnRN(haptics.press);
    }
  );

  const scale = width / Garden.GARDEN.width;
  const gardenHeight = Garden.GARDEN.height * scale;
  const brandTop = height * 0.18;
  const part = { clock, breeze, scale };

  // From the tip of the gap to the flight's start off the left edge, and down to the sunflower.
  const tipX = (width - FLOWER) / 2 + TIP.x;
  const sunflowerTop = height - gardenHeight + (Garden.Sunflower.box[1] - Garden.GARDEN.top) * scale;
  const across = tipX + BEE.width;
  const down = sunflowerTop - PETAL_SIZE.height - (brandTop + TIP.y);

  const glow = useAnimatedStyle(() => ({ opacity: Math.sin(progress(clock.value, beats.glow) * Math.PI) }));
  const bounce = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.09 * Math.sin(progress(clock.value, beats.click) * Math.PI) }],
  }));
  const sparkle = useAnimatedStyle(() => {
    const p = progress(clock.value, beats.click);
    return { opacity: p === 0 ? 0 : 1 - p, transform: [{ scale: 0.5 + 0.8 * Easing.out(Easing.cubic)(p) }] };
  });
  const word = useAnimatedStyle(() => {
    const p = progress(clock.value, beats.word);
    return { opacity: p, transform: [{ translateY: 26 * (1 - Easing.out(Easing.back(1.6))(p)) }] };
  });
  const goldPetal = useAnimatedStyle(() => {
    const t = progress(clock.value, beats.flight);
    const at = flightAt(t);
    const step = progress(clock.value, beats.stepIn);
    const away = 1 - Easing.out(Easing.back(1.4))(step);
    // It hangs from the bee, then turns into the gap over the last stretch.
    const turn = GOLD_TURN * Easing.inOut(Easing.quad)(Math.max((t - 0.72) / 0.28, 0));
    return {
      opacity: Math.min(step * 2, 1),
      transform: [
        { translateX: at.x * across + LOOP * Math.sin(at.loop) + 46 * away },
        { translateY: at.y * down - LOOP * (1 - Math.cos(at.loop)) - 40 * away },
        { rotate: `${turn + 50 * away - (at.loop * 180) / Math.PI}deg` },
      ],
    };
  });
  const bee = useAnimatedStyle(() => {
    const at = flightAt(progress(clock.value, beats.flight));
    const gone = Easing.in(Easing.quad)(progress(clock.value, beats.leave));
    return {
      transform: [
        { translateX: at.x * across + LOOP * Math.sin(at.loop) + gone * (width - tipX + BEE.width) },
        { translateY: at.y * down - LOOP * (1 - Math.cos(at.loop)) - gone * 110 },
        { rotate: `${-8 - 10 * gone - (at.loop * 180) / Math.PI}deg` },
      ],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.garden, { height: gardenHeight }]}>
        <Animated.View style={[styles.glow, glow]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="morning" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={Colors.sun} stopOpacity="0" />
                <Stop offset="0.6" stopColor={Colors.sun} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#morning)" />
          </Svg>
        </Animated.View>
        <Rising {...part} part={Garden.Sun} beat={beats.sun} by={140} />
        <Drifting {...part} part={Garden.CloudLeft} beat={beats.clouds} from={-110} />
        <Drifting {...part} part={Garden.CloudRight} beat={beats.clouds} from={110} />
        <Rising {...part} part={Garden.FarHill} beat={beats.farHill} by={230} />
        <Growing {...part} part={Garden.LeafyTree} beat={beats.leafyTree} sway={0.6} />
        <Growing {...part} part={Garden.Pine} beat={beats.pine} sway={0.6} />
        <Rising {...part} part={Garden.MiddleHill} beat={beats.middleHill} by={160} />
        <Growing {...part} part={Garden.School} beat={beats.school}>
          <Bell {...part} beat={beats.bell} />
        </Growing>
        <Rising {...part} part={Garden.NearHill} beat={beats.nearHill} by={100} />
        <Growing {...part} part={Garden.Sunflower} beat={beats.sunflower} sway={2.5} />
        <Growing {...part} part={Garden.Tulip} beat={beats.tulip} sway={-3.5} />
        <Growing {...part} part={Garden.Poppy} beat={beats.poppy} sway={3.5} />
        <Growing {...part} part={Garden.Daisy} beat={beats.daisy} sway={-2.5} />
      </View>

      <View style={[styles.brand, { top: brandTop }]}>
        <Animated.View style={[styles.flower, bounce]}>
          {GREEN_TURNS.map((turn, i) => (
            <GreenPetal key={turn} clock={clock} beats={beats.petals} order={i} turn={turn} />
          ))}
          <Animated.View style={[styles.goldPetal, goldPetal]}>
            <Svg viewBox="-18 -48 36 48" {...PETAL_SIZE}>
              <Path d={PETAL} fill={GOLD} />
            </Svg>
          </Animated.View>
          <Svg viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
            <Circle cx="60" cy="60" r="9.5" fill={Colors.sky} />
          </Svg>
        </Animated.View>
        <Animated.View style={word}>
          <Wordmark width={260} height={(260 * 103) / 553} />
        </Animated.View>
        {version === 'full' && !still && (
          <View style={[styles.flower, styles.over]}>
            <Animated.View style={[styles.sparkle, sparkle]}>
              <Sparkles />
            </Animated.View>
            <Animated.View style={[styles.bee, bee]}>
              <Bee {...BEE} />
              <Wings />
            </Animated.View>
          </View>
        )}
      </View>
    </View>
  );
}

type MovingProps = {
  part: Garden.GardenPart;
  beat: Beat;
  clock: SharedValue<number>;
  /** Swings between -1 and 1 for as long as the screen is open. */
  breeze: SharedValue<number>;
  /** Points on screen for each unit in the garden drawing. */
  scale: number;
};

function place({ box: [x, y, width, height] }: Garden.GardenPart, scale: number) {
  return {
    position: 'absolute',
    left: x * scale,
    top: (y - Garden.GARDEN.top) * scale,
    width: width * scale,
    height: height * scale,
  } as const;
}

function Drawing({ box, art }: Garden.GardenPart) {
  return (
    <Svg viewBox={box.join(' ')} width="100%" height="100%">
      {art}
    </Svg>
  );
}

/** Comes up from behind whatever is drawn in front of it. */
function Rising({ part, beat, clock, scale, by }: MovingProps & { by: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.value, beat);
    return {
      // Out of sight until then, in case what hides it is still on its way up.
      opacity: p === 0 ? 0 : 1,
      transform: [{ translateY: by * scale * (1 - Easing.out(Easing.cubic)(p)) }],
    };
  });
  return (
    <Animated.View style={[place(part, scale), style]}>
      <Drawing {...part} />
    </Animated.View>
  );
}

/** Slides in from one side, then moves a little with the breeze. */
function Drifting({ part, beat, clock, breeze, scale, from }: MovingProps & { from: number }) {
  const style = useAnimatedStyle(() => {
    const away = 1 - Easing.out(Easing.cubic)(progress(clock.value, beat));
    return { transform: [{ translateX: (from * away + 3 * breeze.value) * scale }] };
  });
  return (
    <Animated.View style={[place(part, scale), style]}>
      <Drawing {...part} />
    </Animated.View>
  );
}

/** Springs up from the ground, then leans up to `sway` degrees with the breeze. */
function Growing({
  part,
  beat,
  clock,
  breeze,
  scale,
  sway = 0,
  children,
}: MovingProps & { sway?: number; children?: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.value, beat);
    return {
      opacity: p === 0 ? 0 : 1,
      transform: [{ rotate: `${sway * breeze.value}deg` }, { scale: Easing.out(Easing.back(1.7))(p) }],
    };
  });
  return (
    <Animated.View style={[place(part, scale), styles.grounded, style]}>
      <Drawing {...part} />
      {children}
    </Animated.View>
  );
}

/** Hangs inside the school, so it is placed from the school's corner. */
function Bell({ beat, clock, scale }: Omit<MovingProps, 'part'>) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.value, beat);
    return { transform: [{ rotate: `${32 * Math.sin(p * 6 * Math.PI) * (1 - p)}deg` }] };
  });
  const [x, y, width, height] = Garden.Bell.box;
  const [schoolX, schoolY] = Garden.School.box;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: (x - schoolX) * scale,
          top: (y - schoolY) * scale,
          width: width * scale,
          height: height * scale,
          transformOrigin: '50% 17%',
        },
        style,
      ]}>
      <Drawing {...Garden.Bell} />
    </Animated.View>
  );
}

type GreenPetalProps = { clock: SharedValue<number>; beats: Beat; order: number; turn: number };

/** The petals share one moment and open in turn, each taking half of it. */
function GreenPetal({ clock, beats: [start, length], order, turn }: GreenPetalProps) {
  const style = useAnimatedStyle(() => {
    const half = length / 2;
    const p = progress(clock.value, [start + (order / (GREEN_TURNS.length - 1)) * half, half]);
    return {
      opacity: Math.min(p * 3, 1),
      transform: [{ scale: 0.2 + 0.8 * Easing.out(Easing.back(1.7))(p) }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg viewBox="0 0 120 120" width={FLOWER} height={FLOWER}>
        <Path d={PETAL} fill={Colors.leaf} transform={`translate(60 60) rotate(${turn})`} />
      </Svg>
    </Animated.View>
  );
}

function Wings() {
  const flap = useSharedValue(1);
  useEffect(() => {
    flap.value = withRepeat(withTiming(0.45, { duration: 65 }), -1, true);
  }, [flap]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: flap.value }] }));
  return (
    <Animated.View style={[styles.wings, style]}>
      <BeeWings width={42} height={29.4} />
    </Animated.View>
  );
}

/** Gold dots around the petal as it clicks in. */
function Sparkles() {
  return (
    <Svg viewBox="-50 -50 100 100" width="100%" height="100%">
      {Array.from({ length: 8 }, (_, i) => (
        <Circle
          key={i}
          cx={(i % 2 ? 36 : 44) * Math.cos((i * Math.PI) / 4)}
          cy={(i % 2 ? 36 : 44) * Math.sin((i * Math.PI) / 4)}
          r={i % 2 ? 2 : 3.2}
          fill={i % 2 ? Colors.sunEdge : GOLD}
        />
      ))}
    </Svg>
  );
}

const SPARKLE = 150;

const styles = StyleSheet.create({
  garden: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  glow: { position: 'absolute', left: 0, right: 0, top: '-20%', bottom: 0 },
  grounded: { transformOrigin: 'bottom' },
  brand: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 18 },
  flower: { width: FLOWER, height: FLOWER },
  over: { position: 'absolute', top: 0 },
  // Placed and turned by its tip, which is the point the bee carries it by.
  goldPetal: {
    position: 'absolute',
    left: TIP.x - PETAL_SIZE.width / 2,
    top: TIP.y,
    ...PETAL_SIZE,
    transformOrigin: 'top',
  },
  sparkle: {
    position: 'absolute',
    left: 89 * UNIT - SPARKLE / 2,
    top: 43 * UNIT - SPARKLE / 2,
    width: SPARKLE,
    height: SPARKLE,
  },
  // Its feet are on the petal's tip, and it turns around them.
  bee: {
    position: 'absolute',
    left: TIP.x - BEE.width / 2,
    top: TIP.y - BEE.height + 3,
    ...BEE,
    transformOrigin: 'bottom',
  },
  wings: { position: 'absolute', left: 6, top: -11, transformOrigin: 'bottom' },
});
