import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Bee, BeeWings } from '@/components/art/bee';
import { Bud } from '@/components/art/bud';
import { Sprout } from '@/components/art/step-marks';
import { flowerOf, type Flower } from '@/components/bench/flowers';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useBreeze, wave } from '@/lib/breeze';
import type { InLine, LineState } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';
import { useLargeText } from '@/lib/use-large-text';

const WORDS: Record<LineState, string> = { waiting: 'Asked', passed: 'Passed', no_answer: 'No answer', yes: 'Yes', out: 'Can\'t', next: 'Next', later: 'From 7:00' };
const GROUND = 92;

type BudRowProps = { line: readonly InLine[]; /** Their place on the bench, which decides their flower. */ placeOf: (matchId: string) => number };

/** Everyone who can be asked, in a row. The bee sits on whoever has the request, and flies on when that changes. */
export function BudRow({ line, placeOf }: BudRowProps) {
  const each = useLargeText() ? 96 : 74;
  const at = Math.max(line.findIndex(({ state }) => state === 'waiting'), 0);
  const someone = line.some(({ state }) => state === 'waiting');
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      alwaysBounceHorizontal={false}
      // Whoever is asked now, with the one before them still in sight.
      contentOffset={{ x: Math.max(0, (at - 2) * each), y: 0 }}
      contentContainerStyle={styles.scroll}
      style={styles.row}>
      <View style={styles.garden} accessible accessibilityLabel={line.map(({ name, state }) => `${firstName(name)}, ${WORDS[state]}`).join('. ')}>
        <View style={styles.ground} />
        {line.map((one) => (
          <Place key={one.match_id} one={one} flower={flowerOf(placeOf(one.match_id))} width={each} />
        ))}
        {someone && <Visitor x={at * each + each / 2} />}
      </View>
    </ScrollView>
  );
}

function Place({ one: { name, state }, flower, width }: { one: InLine; flower: Flower; width: number }) {
  const still = useReducedMotion();
  const grown = state === 'waiting' ? 1 : state === 'next' || state === 'later' ? 0 : 0.68;
  const bud = useSharedValue(grown);
  useEffect(() => {
    // A pass only makes it a little smaller. Nobody did anything wrong.
    if (bud.get() !== grown) bud.set(still ? grown : withTiming(grown, { duration: 620, easing: Easing.inOut(Easing.cubic) }));
  }, [bud, grown, still]);
  const stem = useAnimatedStyle(() => ({ opacity: bud.get() < 0.02 ? 0 : interpolate(bud.get(), [0.68, 1], [0.5, 1], 'clamp'), transform: [{ scale: Math.max(bud.get(), 0.01) }] }));
  const sprout = useAnimatedStyle(() => ({ opacity: 1 - Math.min(bud.get() * 2, 1) }));
  const asked = state === 'waiting';
  return (
    <View style={[styles.place, { width }]}>
      <View style={styles.plot}>
        <Animated.View style={[styles.plant, sprout]}>
          <Sprout width={27} height={27} />
        </Animated.View>
        <Animated.View style={[styles.plant, stem]}>
          <Bud tip={flower.tip} shade={flower.shade} width={27} height={33} />
          <View style={styles.stem} />
        </Animated.View>
      </View>
      <Text type="label" numberOfLines={1} color={asked ? 'ink' : 'muted'} maxFontSizeMultiplier={1.3}>
        {firstName(name)}
      </Text>
      <Text type="small" numberOfLines={1} color={asked ? 'leaf' : 'muted'} maxFontSizeMultiplier={1.3}>
        {WORDS[state]}
      </Text>
    </View>
  );
}

/** Hovers over one bud, and takes a small arc to the next. */
function Visitor({ x }: { x: number }) {
  const still = useReducedMotion();
  const clock = useBreeze();
  const from = useSharedValue(x);
  const to = useSharedValue(x);
  const flown = useSharedValue(1);
  useEffect(() => {
    if (to.get() === x) return;
    from.set(to.get());
    to.set(x);
    flown.set(still ? 1 : 0);
    if (!still) flown.set(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }));
  }, [x, from, to, flown, still]);
  const body = useAnimatedStyle(() => {
    const p = flown.get();
    return {
      transform: [
        { translateX: from.get() + (to.get() - from.get()) * p - 20 },
        { translateY: -17 * Math.sin(p * Math.PI) + 2.4 * wave(clock.get(), 20) },
        { rotate: `${3 * wave(clock.get(), 14)}deg` },
      ],
    };
  });
  const wings = useAnimatedStyle(() => ({ transform: [{ scaleY: flown.get() < 1 ? 0.7 + 0.3 * Math.sin(flown.get() * 90) : 1 }] }));
  return (
    <Animated.View style={[styles.bee, body]}>
      <Animated.View style={[styles.wings, wings]}>
        <BeeWings width={25} height={17.5} />
      </Animated.View>
      <Bee width={40} height={30} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -20, flexGrow: 0 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20 },
  garden: { flexDirection: 'row' },
  ground: { position: 'absolute', left: 6, right: 6, top: GROUND - 3, height: 6, borderRadius: 3, backgroundColor: Colors.leafSoft },
  place: { alignItems: 'center' },
  plot: { height: GROUND + 7, alignSelf: 'stretch' },
  plant: { position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center', transformOrigin: 'bottom' },
  stem: { width: 3.6, height: 20, marginTop: -4, borderRadius: 2, backgroundColor: '#3F8350', zIndex: -1 },
  bee: { position: 'absolute', left: 0, top: 6, width: 40, height: 40, justifyContent: 'flex-end' },
  wings: { position: 'absolute', left: 5, top: 1, transformOrigin: 'bottom' },
});
