// The basket and its fruit are from the V3 Garden art design (Pay 3). It is split so each fruit can drop in by itself.
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { progress, type Beat } from '@/lib/opening';

/** Where the drawing sits in the design. The basket stands on the bottom edge. */
const BOX = { x: 142, y: 22, width: 110, height: 101 };
export const BASKET_RATIO = BOX.width / BOX.height;

/** Each one in its own place. The first three are the ones in the design, and the rest pile up on them. */
const FRUIT = [
  { x: 173.6, y: 76.7, r: 12.8, fill: '#E0604C' },
  { x: 220.8, y: 76.7, r: 12.8, fill: '#8CC873' },
  { x: 197.2, y: 68.8, r: 13.8, fill: '#F2785C' },
  { x: 184.5, y: 58, r: 11.5, fill: '#F6B93B' },
  { x: 209.8, y: 57, r: 11.5, fill: '#B07CC6' },
  { x: 197.4, y: 46.5, r: 11.5, fill: '#8CC873' },
];
/** More than this doesn't fit under the handle. */
export const BASKET_FULL = FRUIT.length;

type BasketProps = {
  width: number;
  /** How many are in it at the end. */
  fruit: number;
  /** With a clock, the last ones drop in, each on its own beat. */
  clock?: SharedValue<number>;
  beats?: readonly Beat[];
};

/** A basket with a fruit for each day that was paid. */
export function Basket({ width, fruit, clock, beats = [] }: BasketProps) {
  const height = width / BASKET_RATIO;
  const scale = width / BOX.width;
  const count = Math.min(fruit, BASKET_FULL);
  const waiting = clock ? Math.min(beats.length, count) : 0;
  // It gives a little under each fruit.
  const body = useAnimatedStyle(() => {
    if (!clock) return {};
    let give = 0;
    for (const [start, length] of beats) {
      const p = progress(clock.get(), [start + length * LANDS, 240]);
      if (p > 0 && p < 1) give = Math.max(give, Math.sin(p * Math.PI));
    }
    return { transform: [{ scaleY: 1 - 0.05 * give }, { scaleX: 1 + 0.025 * give }] };
  });
  return (
    <Animated.View style={[{ width, height }, styles.stands, body]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Layer width={width} height={height}>
        <Path d="M157.8 84.6C161.8 27.5 232.6 27.5 236.6 84.6" fill="none" stroke="#B87A40" strokeWidth="6.9" strokeLinecap="round" />
      </Layer>
      {/* The pile stands behind the ones it rests on. */}
      {FRUIT.map((_, i) => FRUIT.length - 1 - i).map((i) => i < count && <Fruit key={i} at={i} scale={scale} clock={clock} beat={i >= count - waiting ? beats[i - (count - waiting)] : undefined} />)}
      <Layer width={width} height={height}>
        <Path d="M148 82.6H246.4L234.6 122H159.8z" fill="#D79A5B" />
        <Path d="M151.9 92.5H242.5M153.4 102.3H241M154.9 112.2H239.5" fill="none" stroke="#B87A40" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
        <Path d="M159.8 84.6L165.7 122M174.6 84.6L178.5 122M189.3 84.6L191.3 122M204.1 84.6V122M218.9 84.6L216.9 122M233.6 84.6L229.7 122" fill="none" stroke="#B87A40" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
        <Rect x="144.1" y="77.7" width="106.3" height="8.9" rx="4.4" fill="#E7B478" />
      </Layer>
    </Animated.View>
  );
}

function Layer({ width, height, children }: { width: number; height: number; children: React.ReactNode }) {
  return (
    <Svg viewBox={`${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`} width={width} height={height} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

/** How far through its beat a fruit touches down. What is left is one small hop. */
export const LANDS = 0.62;

function Fruit({ at, scale, clock, beat }: { at: number; scale: number; clock?: SharedValue<number>; beat?: Beat }) {
  const { x, y, r, fill } = FRUIT[at];
  // Room for its stalk and leaf.
  const size = r * 3.6;
  const style = useAnimatedStyle(() => {
    if (!clock || !beat) return {};
    const p = progress(clock.get(), beat);
    const fall = Math.min(p / LANDS, 1);
    const hop = p > LANDS ? Math.sin(((p - LANDS) / (1 - LANDS)) * Math.PI) : 0;
    return { opacity: Math.min(p * 8, 1), transform: [{ translateY: (-150 * (1 - fall * fall) - 7 * hop) * scale }, { rotate: `${(at % 2 ? 26 : -26) * (1 - fall)}deg` }] };
  });
  return (
    <Animated.View style={[styles.fruit, { left: (x - size / 2 - BOX.x) * scale, top: (y - size / 2 - BOX.y) * scale }, style]}>
      <Svg viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} width={size * scale} height={size * scale}>
        <Circle r={r} fill={fill} />
        <Circle cx="-3.9" cy="-3.9" r={r * 0.35} fill="#FFFFFF" opacity="0.45" />
        <Path d={`M0 ${-r}v-4.900`} fill="none" stroke="#8A5730" strokeWidth="2" strokeLinecap="round" />
        <G transform={`translate(0 ${-r - 2.9}) rotate(-30)`}>
          <Path d="M0 0C2.2 -3.7 6.6 -3.4 8.9 0C6.6 2.7 2.2 2.7 0 0z" fill="#5DA35B" />
          <Path d="M0 0C2.2 2.7 6.6 2.7 8.9 0z" fill="#3F8350" opacity="0.55" />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** The three hills under it, as wide as the screen. */
export function PayHills({ width, height = 130 }: { width: number; height?: number }) {
  return (
    <View style={[styles.hills, { width: width + 2, height }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg viewBox="0 60 402 70" width={width + 2} height={height} preserveAspectRatio="none">
        <Path d="M0 104Q90 77 200 96T402 87V130H0z" fill="#E3D27E" />
        <Path d="M0 115Q130 97 262 112T402 108V130H0z" fill="#BFCB79" />
        <Path d="M0 123Q110 113 236 121T402 121V130H0z" fill="#9DBE72" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  stands: { transformOrigin: 'bottom' },
  fruit: { position: 'absolute' },
  hills: { position: 'absolute', left: -1, bottom: 0 },
});
