import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { PetalBurst } from '@/components/art/petals';
import { PLANTER, PlanterBack, PlanterFront } from '@/components/art/planter';
import { CloudLeft, FarHill, GARDEN, MiddleHill, NearHill, Sun } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { PART_LOOKS, PartFlower } from '@/components/profile/part-flower';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { levelOf, PARTS, type Part } from '@/lib/profile';
import { useLargeText } from '@/lib/use-large-text';

/** How far up from the soil each flower stands. Uneven, the way things grow. */
const TALL: Record<Part, number> = { basics: 98, experience: 66, credentials: 84, strengths: 58 };
const HEAD = 50;
const BUD = 34;
const LEAVES = 34;

/** How much of the picture the card below covers. */
const GARDEN_OVERLAP = 48;

type ProfileGardenProps = {
  title: string;
  score: number;
  /** The parts whose flower is open. The rest are buds. */
  open: readonly Part[];
  /** The plants sway and let go of some petals. */
  cheering: boolean;
  onPart: (part: Part) => void;
  onAccount: () => void;
};

/** How far along they are: a score, and a flower box with one plant for each part of the profile. */
export function ProfileGarden({ title, score, open, cheering, onPart, onAccount }: ProfileGardenProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const largeText = useLargeText();
  const scale = width / GARDEN.width;
  const box = Math.min(width * 0.54, 250);
  const boxScale = box / PLANTER.width;
  const shown = useCount(score);

  const sway = useSharedValue(0);
  useEffect(() => {
    if (!cheering) return;
    sway.set(0);
    sway.set(withTiming(1, { duration: 1500, easing: Easing.linear }));
  }, [cheering, sway]);

  return (
    <View style={[styles.sky, { paddingTop: insets.top }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[styles.glow, { width: 340, height: 340, right: -96, top: insets.top - 72 }]} />
        <View style={[styles.glow, { width: 210, height: 210, right: -31, top: insets.top - 7 }]} />
        <Svg viewBox={Sun.box.join(' ')} width={92} height={92} style={[styles.piece, { right: 28, top: insets.top + 52 }]}>
          {Sun.art}
        </Svg>
        {!largeText && (
          <Svg viewBox={CloudLeft.box.join(' ')} width={58} height={41} style={[styles.piece, { right: box + 22, top: insets.top + 60 }]}>
            {CloudLeft.art}
          </Svg>
        )}
        <Svg viewBox={`0 100 ${GARDEN.width} 240`} width={width} height={240 * scale} style={[styles.piece, { bottom: -14 * scale }]}>
          {FarHill.art}
          {MiddleHill.art}
        </Svg>
        <Svg viewBox={`0 230 ${GARDEN.width} 110`} width={width} height={110 * scale} style={[styles.piece, { bottom: 6 * scale }]}>
          {NearHill.art}
        </Svg>
        <View style={[styles.lawn, { height: 8 * scale }]} />
      </View>

      <View style={styles.heading}>
        <Text type="title" style={styles.title} numberOfLines={largeText ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {title}
        </Text>
        <Pressable
          onPressIn={haptics.press}
          onPress={onAccount}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="My account"
          style={({ pressed }) => [styles.account, pressed ? { transform: [{ translateY: 2 }] } : { boxShadow: `0 2px 0 ${Colors.skyEdge}` }]}>
          <Icon name="person" />
        </Pressable>
      </View>

      <View style={[styles.ground, largeText && styles.stacked]}>
        <View
          style={styles.score}
          accessible
          accessibilityLabel={`${score} of 100, ${levelOf(score)}. ${open.length} of 4 flowers are open. Only you see this.`}>
          <Text style={styles.number} type="title" maxFontSizeMultiplier={1.2}>
            {shown}
          </Text>
          <Text type="label" style={styles.level} maxFontSizeMultiplier={1.5}>
            of 100 · {levelOf(shown)}
          </Text>
          <Text type="smallHeavy" style={styles.level} maxFontSizeMultiplier={1.5}>
            Only you see this
          </Text>
        </View>

        <View style={{ alignSelf: 'flex-end', width: box, height: TALL.basics + HEAD / 2 + (PLANTER.height - PLANTER.soil) * boxScale }}>
          <PlanterBack width={box} height={PLANTER.height * boxScale} style={styles.box} />
          {PARTS.map((part, i) => (
            <Plant
              key={part}
              part={part}
              open={open.includes(part)}
              // Evenly along the soil, which is a little narrower than the box.
              x={(30 + i * 45) * boxScale}
              width={45 * boxScale}
              roots={(PLANTER.height - PLANTER.soil) * boxScale}
              order={i}
              sway={sway}
              onPress={() => onPart(part)}
            />
          ))}
          <PlanterFront width={box} height={PLANTER.height * boxScale} style={styles.box} pointerEvents="none" />
          {cheering && <PetalBurst count={14} spread={0.95} from={{ x: box / 2, y: TALL.basics / 2 }} />}
        </View>
      </View>
    </View>
  );
}

/** Counts to a new score instead of jumping. */
function useCount(score: number): number {
  const at = useSharedValue(score);
  const [shown, setShown] = useState(score);
  useEffect(() => {
    if (at.get() !== score) at.set(withDelay(220, withTiming(score, { duration: 760, easing: Easing.out(Easing.cubic) })));
  }, [at, score]);
  useAnimatedReaction(
    () => Math.round(at.get()),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setShown, now);
    }
  );
  return shown;
}

type PlantProps = {
  part: Part;
  open: boolean;
  x: number;
  width: number;
  roots: number;
  order: number;
  sway: SharedValue<number>;
  onPress: () => void;
};

/** A bud that opens into a flower when its part is finished, and closes again if the part is emptied. */
function Plant({ part, open, x, width, roots, order, sway, onPress }: PlantProps) {
  const still = useReducedMotion();
  const grown = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    const target = open ? 1 : 0;
    if (grown.get() === target) return;
    grown.set(withDelay(open ? 120 : 0, withTiming(target, { duration: open ? 760 : 300, easing: open ? Easing.out(Easing.back(1.5)) : Easing.out(Easing.cubic) })));
  }, [grown, open]);

  const lean = useAnimatedStyle(() => {
    const p = sway.get();
    const turn = still ? 0 : 5.5 * Math.sin(p * Math.PI * 5 + order * 0.7) * (1 - p) * Math.min(p * 6, 1);
    return { transform: [{ rotate: `${turn}deg` }] };
  });
  const flower = useAnimatedStyle(() => ({ opacity: grown.get() < 0.02 ? 0 : 1, transform: [{ scale: Math.max(grown.get(), 0.01) }] }));
  const bud = useAnimatedStyle(() => {
    const left = Math.max(0, 1 - grown.get() * 2.5);
    return { opacity: left < 0.02 ? 0 : 1, transform: [{ scale: Math.max(left, 0.01) }] };
  });

  const tall = TALL[part];
  const low = tall * 0.72;
  return (
    <Pressable
      onPressIn={haptics.select}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${PART_LOOKS[part].name}, ${open ? 'done' : 'still to grow'}`}
      style={({ pressed }) => [styles.plant, { left: x - width / 2, width, bottom: roots, height: tall + HEAD / 2 }, pressed && styles.pressed]}>
      <Animated.View style={[styles.lean, lean]}>
        <Animated.View style={[styles.stand, bud]}>
          <View style={[styles.stem, { height: low }]} />
          <View style={[styles.head, { bottom: low - BUD / 2 }]}>
            <PartFlower part={part} open={false} size={BUD} />
          </View>
        </Animated.View>
        <Animated.View style={[styles.stand, flower]}>
          <View style={[styles.stem, { height: tall }]} />
          <View style={[styles.head, { bottom: tall - HEAD / 2 }]}>
            <PartFlower part={part} open size={HEAD} />
          </View>
        </Animated.View>
        <View style={styles.leaves}>
          <Sprout width={LEAVES} height={LEAVES} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const DARK_GREEN = '#2B4527';

const styles = StyleSheet.create({
  // The card below is pulled up over this, so the picture sits behind it.
  sky: {
    overflow: 'hidden',
    marginBottom: -GARDEN_OVERLAP,
    paddingBottom: GARDEN_OVERLAP + 14,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: '#C3E4F6',
  },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.3 },
  piece: { position: 'absolute' },
  lawn: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#8ABD76' },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 6, paddingHorizontal: Gutter },
  title: { flex: 1, fontSize: 31, lineHeight: 40 },
  account: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: Colors.skyEdge,
    backgroundColor: Colors.white,
  },
  ground: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingLeft: Gutter, paddingRight: 14 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  score: { flexShrink: 1, paddingBottom: 22 },
  number: { fontSize: 58, lineHeight: 66, marginBottom: -10, letterSpacing: -2, color: Colors.leafDark, fontVariant: ['tabular-nums'] },
  level: { color: DARK_GREEN },
  box: { position: 'absolute', left: 0, bottom: 0 },
  plant: { position: 'absolute' },
  pressed: { transform: [{ scale: 0.94 }], transformOrigin: 'bottom' },
  lean: { flex: 1, alignItems: 'center', transformOrigin: 'bottom' },
  stand: { ...StyleSheet.absoluteFill, alignItems: 'center', transformOrigin: 'bottom' },
  stem: { position: 'absolute', bottom: 0, width: 5, borderRadius: 3, backgroundColor: '#3F8350' },
  head: { position: 'absolute' },
  leaves: { position: 'absolute', bottom: 0 },
});
