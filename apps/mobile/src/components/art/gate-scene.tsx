// Drawn by hand to match the V3 Garden art design: a garden gate that opens, with their own flowers still behind it.
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { BendingFlower } from '@/components/art/bending-flower';
import { ButterflyBody, ButterflyWings } from '@/components/art/butterfly';
import { FallingPetal } from '@/components/art/petals';
import { CloudLeft, CloudRight, Sun, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf } from '@/components/bench/flowers';
import { Colors } from '@/constants/theme';
import { progress, type Beat } from '@/lib/opening';

/** In milliseconds: the latch, the two doors, the flowers from the middle out, and a visitor. */
export const GATE = {
  latch: [0, 260],
  doors: [240, 1150],
  flowers: [640, 760],
  next: 130,
  words: [900, 460],
  visitor: [1500, 1200],
  petals: [1250, 1750],
  length: 3100,
} as const satisfies Record<string, Beat | number>;

export const GATE_BOX = { width: 402, height: 340 } as const;
export const GATE_SKY = Colors.sky;
export const GATE_GROUND = '#8ABD76';

/** The opening between the posts, and how far the fence reaches up. */
const DOOR = { left: 129, right: 273, top: 176, foot: 300 };
const WIDE = (DOOR.right - DOOR.left) / 2;
const TALL = DOOR.foot - DOOR.top;

/** From the middle out, so one flower stands in the open gate. */
const BED = [
  { x: 201, foot: 272, width: 124 },
  { x: 84, foot: 262, width: 104 },
  { x: 318, foot: 262, width: 104 },
  { x: 32, foot: 258, width: 84 },
  { x: 370, foot: 258, width: 84 },
];
const FALLING = 10;
const PATH = '#F3E3B8';

const WOOD = { light: '#FFFDF6', side: '#EADFC6', line: '#D9C9A4', gate: '#E7B36C', gateSide: '#C98F4E', gateLine: '#A9713A' };

type GateSceneProps = {
  clock: SharedValue<number>;
  width: number;
  /** How many of them have a place on their bench, for that many flowers. */
  count: number;
  still: boolean;
};

export function GateScene({ clock, width, count, still }: GateSceneProps) {
  const scale = width / GATE_BOX.width;
  const height = GATE_BOX.height * scale;
  const bed = BED.slice(0, Math.min(Math.max(count, 3), BED.length));
  const box = `0 0 ${GATE_BOX.width} ${GATE_BOX.height}`;
  return (
    <View style={{ width, height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Piece part={Sun} left={34} top={0} scale={scale} />
      <Piece part={CloudLeft} left={150} top={8} scale={scale * 0.9} />
      <Piece part={CloudRight} left={312} top={22} scale={scale * 0.9} />
      {/* A hair wider than the screen, so rounding leaves no line of sky at its sides. */}
      <Svg viewBox={box} width={width + 2} height={height} preserveAspectRatio="none" style={styles.hills}>
        <Path d="M0 176Q96 122 206 158T402 140V340H0z" fill="#BFDDB4" />
        <Path d="M0 210Q124 176 246 202T402 194V340H0z" fill="#A3CC8C" />
        <Path d="M0 250Q120 232 230 246T402 244V340H0z" fill="#97C582" />
        {/* The path, from the gate into the garden. */}
        <Path d="M192 236Q176 268 147 302H255Q226 268 210 236z" fill={PATH} />
      </Svg>
      {bed.map((spot, i) => (
        <Waiting key={spot.x} clock={clock} spot={spot} order={i} scale={scale} />
      ))}
      <Svg viewBox={box} width={width} height={height} style={StyleSheet.absoluteFill}>
        <Fence from={-6} to={DOOR.left - 16} />
        <Fence from={DOOR.right + 16} to={408} />
      </Svg>
      <Door clock={clock} scale={scale} side="left" />
      <Door clock={clock} scale={scale} side="right" />
      <Svg viewBox={box} width={width} height={height} style={StyleSheet.absoluteFill}>
        <Arch />
        <Path d="M0 306Q100 292 201 300T402 298V340H0z" fill={GATE_GROUND} />
        <Path d="M150 296.500C142 309 131 326 124 340H278C271 326 260 309 252 296.500z" fill={PATH} />
      </Svg>
      <Visitor clock={clock} scale={scale} />
      {!still && Array.from({ length: FALLING }, (_, i) => <FallingPetal key={i} clock={clock} beat={GATE.petals} order={i} of={FALLING} from={{ x: 201 * scale, y: 96 * scale }} spread={0.95} />)}
    </View>
  );
}

/** A flower that stood there all along, as a bud. It opens once someone comes in. */
function Waiting({ clock, spot, order, scale }: { clock: SharedValue<number>; spot: (typeof BED)[number]; order: number; scale: number }) {
  const beat: Beat = [GATE.flowers[0] + order * GATE.next, GATE.flowers[1]];
  const opened = useDerivedValue(() => Easing.out(Easing.back(1.6))(progress(clock.get(), beat)));
  const closed = useDerivedValue(() => Math.max(1 - opened.get(), 0));
  const up = useDerivedValue(() => 0.84 + 0.16 * opened.get());
  const leaves = spot.width * 0.4 * scale;
  return (
    <View style={[styles.piece, { left: (spot.x - spot.width / 2) * scale, top: (spot.foot - spot.width * 1.2) * scale }]}>
      <BendingFlower flower={flowerOf(order)} up={up} closed={closed} width={spot.width * scale} head={56} stem={4.6} />
      <View style={[styles.leaves, { left: spot.width * 0.3 * scale }]}>
        <Sprout width={leaves} height={leaves} />
      </View>
    </View>
  );
}

function Fence({ from, to }: { from: number; to: number }) {
  const count = Math.floor((to - from) / 24);
  const step = (to - from) / count;
  return (
    <G>
      <Rect x={from} y="226" width={to - from} height="9" rx="3" fill={WOOD.side} />
      <Rect x={from} y="272" width={to - from} height="9" rx="3" fill={WOOD.side} />
      {Array.from({ length: count }, (_, i) => {
        const x = from + i * step + (step - 15) / 2;
        return <Path key={i} d={`M${x} 306V214L${x + 7.5} 203L${x + 15} 214V306z`} fill={WOOD.light} stroke={WOOD.line} strokeWidth="1.4" strokeLinejoin="round" />;
      })}
    </G>
  );
}

/** Each door turns around its own post, away from whoever comes in. */
function Door({ clock, scale, side }: { clock: SharedValue<number>; scale: number; side: 'left' | 'right' }) {
  const left = side === 'left';
  const turn = useAnimatedStyle(() => {
    const p = Easing.inOut(Easing.cubic)(progress(clock.get(), GATE.doors));
    // It settles with a small swing.
    const swing = Math.sin(progress(clock.get(), [GATE.doors[0] + GATE.doors[1] - 120, 620]) * Math.PI * 2) * 3 * (1 - progress(clock.get(), [GATE.doors[0] + GATE.doors[1] - 120, 620]));
    return { transform: [{ perspective: 620 }, { rotateY: `${(left ? 1 : -1) * (74 * p + swing)}deg` }] };
  });
  const latch = useAnimatedStyle(() => ({ transform: [{ rotate: `${-38 * Math.sin(progress(clock.get(), GATE.latch) * Math.PI)}deg` }] }));
  return (
    // Flat on the page. On an iPhone the part that turns away would go behind the hills.
    <View collapsable={false} style={[styles.piece, { left: (left ? DOOR.left : DOOR.left + WIDE) * scale, top: DOOR.top * scale, width: WIDE * scale, height: TALL * scale }]}>
      <Animated.View style={[styles.door, { transformOrigin: left ? 'left' : 'right' }, turn]}>
        <Svg viewBox={`0 0 ${WIDE} ${TALL}`} width={WIDE * scale} height={TALL * scale}>
          {/* Mirrored for the other side, so the tops make one curve together. */}
          <G transform={left ? undefined : `translate(${WIDE} 0) scale(-1 1)`}>
            {[0, 1, 2, 3].map((i) => {
              const x = 3 + i * 17;
              const top = 27 - i * 7;
              return <Path key={i} d={`M${x} ${TALL}V${top + 7}Q${x + 7.5} ${top - 5} ${x + 15} ${top + 7}V${TALL}z`} fill={WOOD.gate} stroke={WOOD.gateLine} strokeWidth="1.5" strokeLinejoin="round" />;
            })}
            <Rect x="1" y="46" width={WIDE - 3} height="9" rx="3" fill={WOOD.gateSide} />
            <Rect x="1" y="98" width={WIDE - 3} height="9" rx="3" fill={WOOD.gateSide} />
            <Path d={`M5 97L${WIDE - 6} 56`} stroke={WOOD.gateSide} strokeWidth="7" strokeLinecap="round" />
          </G>
        </Svg>
        {left && (
          <Animated.View style={[styles.piece, styles.latch, { right: -7 * scale, top: 68 * scale }, latch]}>
            <Svg viewBox="0 0 20 10" width={20 * scale} height={10 * scale}>
              <Rect x="1" y="2" width="18" height="6" rx="3" fill="#8E8872" />
              <Circle cx="4.500" cy="5" r="3.500" fill="#6E6958" />
            </Svg>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

const VINE = [
  { x: 117, y: 214, turn: -60 },
  { x: 116, y: 168, turn: -84 },
  { x: 126, y: 132, turn: -40 },
  { x: 152, y: 104, turn: -20 },
  { x: 186, y: 90, turn: 8 },
  { x: 222, y: 91, turn: -8 },
  { x: 254, y: 106, turn: 24 },
  { x: 277, y: 134, turn: 46 },
  { x: 286, y: 170, turn: 84 },
  { x: 285, y: 216, turn: 62 },
];
const BLOSSOMS = [
  { x: 120, y: 148, fill: '#F48FB2' },
  { x: 138, y: 116, fill: '#FFC933' },
  { x: 168, y: 95, fill: '#C9A5EA' },
  { x: 203, y: 88, fill: '#F48FB2' },
  { x: 238, y: 96, fill: '#FFC933' },
  { x: 266, y: 118, fill: '#F2785C' },
  { x: 283, y: 150, fill: '#C9A5EA' },
];

/** Two posts and a bow over the gate, grown over with flowers. */
function Arch() {
  return (
    <G>
      <Path d="M121 306V168C121 64 281 64 281 168V306" fill="none" stroke={WOOD.line} strokeWidth="15" strokeLinecap="butt" />
      <Path d="M121 306V168C121 64 281 64 281 168V306" fill="none" stroke={WOOD.light} strokeWidth="12" strokeLinecap="butt" />
      <Path d="M118 300C126 262 112 232 120 196C112 150 130 92 201 90C272 92 290 150 282 196C290 232 276 262 284 300" fill="none" stroke="#3F8350" strokeWidth="3.4" strokeLinecap="round" />
      {VINE.map(({ x, y, turn }) => (
        <Path key={`${x}-${y}`} d="M0 0C-7 -4 -7 -13 0 -19C7 -13 7 -4 0 0z" fill="#5DA35B" transform={`translate(${x} ${y}) rotate(${turn})`} />
      ))}
      {BLOSSOMS.map(({ x, y, fill }) => (
        <G key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          {[0, 72, 144, 216, 288].map((turn) => (
            <Ellipse key={turn} cy="-5.500" rx="4" ry="5.200" fill={fill} transform={`rotate(${turn})`} />
          ))}
          <Circle r="3.200" fill={fill === '#FFC933' ? '#B87A40' : '#FFE08A'} />
        </G>
      ))}
    </G>
  );
}

/** A butterfly that comes out to meet them, and sits down on the bow. */
function Visitor({ clock, scale }: { clock: SharedValue<number>; scale: number }) {
  const wide = 42 * scale;
  const tall = wide * 0.853;
  const body = useAnimatedStyle(() => {
    const p = progress(clock.get(), GATE.visitor);
    const left = 1 - Easing.out(Easing.quad)(p);
    return {
      opacity: p === 0 ? 0 : 1,
      transform: [{ translateX: -44 * scale * Math.sin(left * Math.PI * 1.4) }, { translateY: 130 * scale * left }, { rotate: `${18 * Math.sin(left * Math.PI * 1.4)}deg` }, { scale: 0.6 + 0.4 * (1 - left) }],
    };
  });
  const wings = useAnimatedStyle(() => {
    const beat = progress(clock.get(), GATE.visitor) < 1 ? (1 + Math.sin(clock.get() / 38)) / 2 : 0;
    return { transform: [{ scaleX: 1 - 0.6 * beat }] };
  });
  return (
    <Animated.View style={[styles.piece, { left: 226 * scale - wide / 2, top: 84 * scale - tall, width: wide, height: tall }, body]}>
      <Animated.View style={[styles.piece, wings]}>
        <ButterflyWings width={wide} height={tall} />
      </Animated.View>
      <ButterflyBody width={wide} height={tall} />
    </Animated.View>
  );
}

function Piece({ part: { box, art }, left, top, scale }: { part: GardenPart; left: number; top: number; scale: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={box[2] * scale} height={box[3] * scale} style={[styles.piece, { left: left * scale, top: top * scale }]}>
      {art}
    </Svg>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  door: { width: '100%', height: '100%' },
  hills: { position: 'absolute', left: -1, top: 0 },
  leaves: { position: 'absolute', bottom: -2 },
  latch: { transformOrigin: 'left' },
});
