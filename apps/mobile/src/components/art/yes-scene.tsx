// Drawn by hand to match the V3 Garden art design, with its schoolhouse, sun and clouds.
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { FallingPetal } from '@/components/art/petals';
import { Bell, CloudLeft, CloudRight, School, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the flower opens, the vine grows across the valley, and the bell answers. */
export const YES = {
  flower: [0, 700],
  vine: [520, 1300],
  bell: [1700, 1700],
  words: [1700, 480],
  petals: [1720, 1900],
  length: 3700,
} as const;

/** The size of the drawing. Below it the hill goes on in one color. */
export const YES_BOX = { width: 402, height: 340 } as const;
export const YES_GROUND = '#8ABD76';

const FLOWER = { x: 78, foot: 226, width: 118 };
/** The schoolhouse, standing on the hill on the right. */
const HOUSE = { x: 296, foot: 214, scale: 0.86 };

/** From the flower, down through the valley and up to the door. Each row is one curve: two handles and its end. */
const FROM = [80, 224] as const;
const CURVES = [
  [112, 214, 132, 262, 166, 274],
  [198, 285, 216, 262, 236, 246],
  [252, 233, 270, 232, 290, 218],
] as const;
const VINE = `M${FROM.join(' ')}${CURVES.map((curve) => `C${curve.join(' ')}`).join('')}`;

/** Points along the vine, with how far along they are. Worked out once. */
const TRACE = (() => {
  const points: { x: number; y: number; at: number }[] = [{ x: FROM[0], y: FROM[1], at: 0 }];
  let [x0, y0] = FROM as readonly number[];
  for (const [x1, y1, x2, y2, x3, y3] of CURVES) {
    for (let step = 1; step <= 40; step++) {
      const t = step / 40;
      const u = 1 - t;
      const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      const last = points[points.length - 1];
      points.push({ x, y, at: last.at + Math.hypot(x - last.x, y - last.y) });
    }
    [x0, y0] = [x3, y3];
  }
  return points;
})();
const LONG = TRACE[TRACE.length - 1].at;
const pointAt = (share: number) => TRACE.find(({ at }) => at >= share * LONG) ?? TRACE[TRACE.length - 1];

/** What grows on it: leaves on both sides, and small flowers between them. */
const LEAVES = [0.1, 0.24, 0.36, 0.5, 0.64, 0.77, 0.9].map((share, i) => ({ share, turn: i % 2 ? 62 : -72 }));
const BLOSSOMS = [
  { share: 0.17, fill: '#F48FB2' },
  { share: 0.31, fill: '#FFC933' },
  { share: 0.44, fill: '#C9A5EA' },
  { share: 0.57, fill: '#F2785C' },
  { share: 0.71, fill: '#F48FB2' },
  { share: 0.84, fill: '#7DB2E8' },
];
const FALLING = 9;

const Line = Animated.createAnimatedComponent(Path);

type Timed = { clock: SharedValue<number> };

/** Two hills that grow together: a flower on one, a schoolhouse on the other, and a vine between them. */
export function YesScene({ clock, width, still }: Timed & { width: number; still: boolean }) {
  const scale = width / YES_BOX.width;
  const up = useDerivedValue(() => 0.35 + 0.65 * Easing.out(Easing.back(1.7))(progress(clock.get(), YES.flower)));
  const closed = useDerivedValue(() => 1 - Easing.out(Easing.cubic)(progress(clock.get(), [YES.flower[0] + 200, YES.flower[1] - 200])));
  const line = useAnimatedProps(() => ({ strokeDashoffset: LONG * (1 - Easing.inOut(Easing.quad)(progress(clock.get(), YES.vine))) }));
  const house = HOUSE.scale * scale;
  const [hx, hy, hw, hh] = School.box;
  return (
    <View style={{ width, height: YES_BOX.height * scale }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Piece part={CloudLeft} left={128} top={14} scale={scale * 0.9} />
      <Piece part={Sun} left={26} top={0} scale={scale} />
      {/* A hair wider than the screen. At its exact width, rounding leaves a thin line of sky on both sides. */}
      <Svg viewBox={`0 0 ${YES_BOX.width} ${YES_BOX.height}`} width={width + 2} height={YES_BOX.height * scale} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 214Q120 150 236 206T402 176V340H0z" fill="#BFDDB4" />
        <Path d="M172 340C200 238 246 204 304 204C352 204 386 218 402 228V340z" fill="#A3CC8C" />
        <Path d="M0 230C36 208 96 208 136 236C182 268 214 306 236 340H0z" fill="#97C582" />
        <Path d="M0 316Q120 286 214 300T402 304V340H0z" fill={YES_GROUND} />
      </Svg>
      <Piece part={CloudRight} left={330} top={8} scale={scale * 0.85} />
      <View style={[styles.piece, { left: HOUSE.x * scale - (203.4 - hx) * house, top: HOUSE.foot * scale - (242 - hy) * house, width: hw * house, height: hh * house }]}>
        <Drawing part={School} />
        <Ringing clock={clock} house={house} />
      </View>
      <Svg viewBox={`0 0 ${YES_BOX.width} ${YES_BOX.height}`} width={width} height={YES_BOX.height * scale} style={StyleSheet.absoluteFill}>
        <Line d={VINE} fill="none" stroke="#3F8350" strokeWidth={5} strokeLinecap="round" strokeDasharray={[LONG, LONG + 10]} animatedProps={line} />
      </Svg>
      {LEAVES.map(({ share, turn }) => (
        <Growing key={share} clock={clock} share={share} scale={scale} size={26}>
          <G transform={`rotate(${turn})`}>
            <Path d="M0 0C-7 -4 -7 -13 0 -19C7 -13 7 -4 0 0z" fill="#5DA35B" />
          </G>
        </Growing>
      ))}
      {BLOSSOMS.map(({ share, fill }) => (
        <Growing key={share} clock={clock} share={share} scale={scale} size={27} bounce>
          {[0, 72, 144, 216, 288].map((turn) => (
            <Ellipse key={turn} cy="-7.500" rx="5" ry="6.500" fill={fill} transform={`rotate(${turn})`} />
          ))}
          <Circle r="4" fill={fill === '#FFC933' ? '#B87A40' : '#FFE08A'} />
        </Growing>
      ))}
      <View style={[styles.piece, { left: (FLOWER.x - FLOWER.width / 2) * scale, top: FLOWER.foot * scale - FLOWER.width * 1.2 * scale }]}>
        {/* The first flower is what a sub sees on every bench of their own. */}
        <BendingFlower flower={flowerOf(0)} up={up} closed={closed} width={FLOWER.width * scale} head={62} stem={4.6} />
      </View>
      <View style={[styles.piece, { left: (FLOWER.x - 24) * scale, top: (FLOWER.foot - 40) * scale }]}>
        <Sprout width={48 * scale} height={48 * scale} />
      </View>
      {!still &&
        Array.from({ length: FALLING }, (_, i) => (
          <FallingPetal key={i} clock={clock} beat={YES.petals} order={i} of={FALLING} from={{ x: HOUSE.x * scale, y: (HOUSE.foot - 120) * scale }} spread={0.8} />
        ))}
    </View>
  );
}

/** A leaf or a flower that comes out when the vine gets to it. */
function Growing({ clock, share, scale, size, bounce, children }: Timed & { share: number; scale: number; size: number; bounce?: boolean; children: React.ReactNode }) {
  const { x, y } = pointAt(share);
  // The vine starts and ends slowly, so this is when it is really here.
  const eased = share < 0.5 ? Math.sqrt(share / 2) : 1 - Math.sqrt((1 - share) / 2);
  const beat: Beat = [YES.vine[0] + eased * YES.vine[1], 420];
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Easing.out(Easing.back(bounce ? 2.2 : 1.3))(progress(clock.get(), beat)) }] }));
  const box = size * 1.6;
  return (
    <Animated.View style={[styles.piece, { left: (x - box / 2) * scale, top: (y - box / 2) * scale }, style]}>
      <Svg viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`} width={box * scale} height={box * scale}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** The bell hangs from its top, inside the school. */
function Ringing({ clock, house }: Timed & { house: number }) {
  const style = useAnimatedStyle(() => {
    const p = progress(clock.get(), YES.bell);
    return { transform: [{ rotate: `${34 * Math.sin(p * 8 * Math.PI) * (1 - p)}deg` }] };
  });
  const [x, y, width, height] = Bell.box;
  return (
    <Animated.View
      style={[styles.piece, styles.bell, { left: (x - School.box[0]) * house, top: (y - School.box[1]) * house, width: width * house, height: height * house }, style]}>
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
  bell: { transformOrigin: '50% 17%' },
});
