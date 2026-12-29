import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';

import { PetalBurst } from '@/components/art/petals';
import { CloudLeft, CloudRight, Daisy, FarHill, GARDEN, LeafyTree, MiddleHill, NearHill, Pine, Sun, Tulip, type GardenPart } from '@/components/art/splash-scene';
import { Sprout } from '@/components/art/step-marks';
import { Butterfly } from '@/components/profile/butterfly';
import { PART_LOOKS, PartFlower } from '@/components/profile/part-flower';
import { ScoreRing } from '@/components/profile/score-ring';
import { Text } from '@/components/ui/text';
import { Gutter } from '@/constants/theme';
import { useBreeze, wave } from '@/lib/breeze';
import { haptics } from '@/lib/haptics';
import { PARTS, type Part } from '@/lib/profile';

/** How far up from the ground each flower stands. Uneven, the way things grow, and level as a group. */
const TALL: Record<Part, number> = { basics: 132, experience: 104, credentials: 138, strengths: 112 };
const HEAD = 72;
const BUD = 46;
const LEAVES = 50;
/** A bud stands lower than the flower it turns into. */
const LOW = 0.74;
/** From the greeting down to the soil. The butterfly needs some of it above the highest flower. */
const FIELD = TALL.credentials + HEAD / 2 + 10;
/** From the soil down to the button. */
const GROUND = 30;

/** How much of the picture the button below covers. */
const GARDEN_OVERLAP = 30;

type ProfileGardenProps = {
  title: string;
  score: number;
  /** The parts whose flower is open. The rest are buds. */
  open: readonly Part[];
  /** The plant to look at first. Null once they have all been seen to. */
  next: Part | null;
  /** The plants sway and let go of some petals. */
  cheering: boolean;
  /** They are taking a break, so every flower is a bud until they are back. */
  closed: boolean;
  onPart: (part: Part) => void;
  onAccount: () => void;
};

/** The garden from the sign-up, with one plant for each part of the profile, and their score beside the greeting. */
export function ProfileGarden({ title, score, open, next, cheering, closed, onPart, onAccount }: ProfileGardenProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const field = Math.min(width * 0.86, 380);
  const each = field / PARTS.length;
  const height = insets.top + 58 + FIELD + GROUND + GARDEN_OVERLAP;
  const scale = width / GARDEN.width;

  const sway = useSharedValue(0);
  useEffect(() => {
    if (!cheering) return;
    sway.set(0);
    sway.set(withTiming(1, { duration: 1500, easing: Easing.linear }));
  }, [cheering, sway]);

  const across = (i: number) => (i + 0.5) * each;
  const tops = PARTS.map((part, i) => ({
    x: across(i) + 6,
    y: FIELD - (open.includes(part) && !closed ? TALL[part] + HEAD * 0.4 : TALL[part] * LOW + BUD * 0.8),
  }));

  const clock = useBreeze();
  const shine = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.05 * wave(clock.get(), 8) }] }));
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: 16 * wave(clock.get(), 2) }] }));
  const far = useAnimatedStyle(() => ({ transform: [{ translateX: -10 * wave(clock.get(), 3, 0.2) }] }));

  return (
    <View style={[styles.sky, { height, paddingTop: insets.top }]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[styles.light, { width: 420, height: 420, left: width / 2 - 210, bottom: 0 }]} />
        <View style={[styles.light, { width: 270, height: 270, left: width / 2 - 135, bottom: 75 }]} />
        <Animated.View renderToHardwareTextureAndroid style={[styles.piece, { left: width * 0.52 - 44, top: insets.top + 44 }, shine]}>
          <Piece part={Sun} width={88} />
        </Animated.View>
        <Animated.View renderToHardwareTextureAndroid style={[styles.piece, { left: width * 0.3, top: insets.top + 50 }, near]}>
          <Piece part={CloudLeft} width={66} />
        </Animated.View>
        <Animated.View renderToHardwareTextureAndroid style={[styles.piece, { right: width * 0.2, top: insets.top + 66 }, far]}>
          <Piece part={CloudRight} width={48} />
        </Animated.View>
        <Hills part={FarHill} scale={scale} />
        <View style={[styles.piece, { left: -16, bottom: 158 * scale }]}>
          <Piece part={Pine} width={50} />
        </View>
        <View style={[styles.piece, { right: -22, bottom: 160 * scale }]}>
          <Piece part={LeafyTree} width={68} />
        </View>
        <Hills part={MiddleHill} scale={scale} />
        <Hills part={NearHill} scale={scale} />
      </View>

      <View style={styles.heading}>
        {/* One line, as a second would run into the flowers. A long name gets smaller instead. */}
        <Text type="title" style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.45} maxFontSizeMultiplier={1.4}>
          {title}
        </Text>
        <ScoreRing score={score} onPress={onAccount} />
      </View>

      <View style={[styles.field, { left: (width - field) / 2, width: field }]}>
        {PARTS.map((part, i) => (
          <Plant
            key={part}
            part={part}
            open={open.includes(part)}
            shut={closed}
            next={part === next && !closed}
            x={across(i)}
            width={each}
            order={i}
            clock={clock}
            sway={sway}
            onPress={() => onPart(part)}
          />
        ))}
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[styles.piece, { left: 8, bottom: GARDEN_OVERLAP + 6 }]}>
          <Piece part={Daisy} width={24} />
        </View>
        <View style={[styles.piece, { right: 10, bottom: GARDEN_OVERLAP + 4 }]}>
          <Piece part={Tulip} width={24} />
        </View>
      </View>
      <View style={[styles.field, { left: (width - field) / 2, width: field }]} pointerEvents="none">
        <Butterfly clock={clock} tops={tops} at={next && PARTS.indexOf(next)} />
        {cheering && <PetalBurst count={14} spread={0.95} from={{ x: field / 2, y: FIELD / 2 }} />}
      </View>
    </View>
  );
}

/** One thing from the garden, on its own. */
function Piece({ part: { box, art }, width }: { part: GardenPart; width: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={width} height={(width * box[3]) / box[2]}>
      {art}
    </Svg>
  );
}

/** A hill, from its place in the whole garden. */
function Hills({ part: { box, art }, scale }: { part: GardenPart; scale: number }) {
  return (
    <Svg viewBox={box.join(' ')} width={box[2] * scale} height={box[3] * scale} style={[styles.piece, { left: 0, bottom: 0 }]}>
      {art}
    </Svg>
  );
}

type PlantProps = {
  part: Part;
  open: boolean;
  shut: boolean;
  next: boolean;
  x: number;
  width: number;
  order: number;
  clock: SharedValue<number>;
  sway: SharedValue<number>;
  onPress: () => void;
};

/** A bud that opens into a flower when its part is finished, and closes again if the part is emptied. */
function Plant({ part, open, shut, next, x, width, order, clock, sway, onPress }: PlantProps) {
  const still = useReducedMotion();
  const out = open && !shut;
  const grown = useSharedValue(out ? 1 : 0);
  useEffect(() => {
    const target = out ? 1 : 0;
    if (grown.get() === target) return;
    grown.set(withDelay(out ? 120 : 0, withTiming(target, { duration: out ? 760 : 420, easing: out ? Easing.out(Easing.back(1.5)) : Easing.out(Easing.cubic) })));
  }, [grown, out]);

  const lean = useAnimatedStyle(() => {
    const p = sway.get();
    const cheer = 5.5 * Math.sin(p * Math.PI * 5 + order * 0.7) * (1 - p) * Math.min(p * 6, 1);
    // The breeze reaches one plant after another, and comes and goes.
    const t = clock.get();
    const breeze = 2.5 * wave(t, 10, -order * 0.13) * (0.8 + 0.2 * wave(t, 3, -order * 0.04));
    return { transform: [{ rotate: `${still ? 0 : cheer + breeze}deg` }] };
  });
  const flower = useAnimatedStyle(() => ({ opacity: grown.get() < 0.02 ? 0 : 1, transform: [{ scale: Math.max(grown.get(), 0.01) }] }));
  const bud = useAnimatedStyle(() => {
    const left = Math.max(0, 1 - grown.get() * 2.5);
    return { opacity: left < 0.02 ? 0 : 1, transform: [{ scale: Math.max(left, 0.01) }] };
  });
  // The next one swells a little, as if it is about to open.
  const swell = useAnimatedStyle(() => ({ transform: [{ scale: next && !still ? 1.05 + 0.05 * wave(clock.get(), 20) : 1 }] }));

  const tall = TALL[part];
  const low = tall * LOW;
  return (
    <Pressable
      onPressIn={haptics.select}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${PART_LOOKS[part].name}, ${open ? 'done' : 'still to grow'}`}
      style={({ pressed }) => [styles.plant, { left: x - width / 2, width, height: tall + HEAD / 2 }, pressed && styles.pressed]}>
      {/* Android would draw every flower again on each frame. This way it moves a picture it already has. */}
      <Animated.View renderToHardwareTextureAndroid style={[styles.lean, lean]}>
        <Animated.View style={[styles.stand, bud]}>
          <View style={[styles.stem, { height: low }]} />
          <Animated.View style={[styles.head, { bottom: low - BUD * 0.3 }, swell]}>
            <PartFlower part={part} open={false} size={BUD} />
          </Animated.View>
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

const styles = StyleSheet.create({
  // The button below is pulled up over this, so the picture sits behind it.
  sky: {
    overflow: 'hidden',
    marginBottom: -GARDEN_OVERLAP,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    backgroundColor: '#C3E4F6',
  },
  light: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.3 },
  piece: { position: 'absolute' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 6, paddingHorizontal: Gutter },
  title: { flex: 1, fontSize: 31, lineHeight: 40 },
  field: { position: 'absolute', bottom: GARDEN_OVERLAP + GROUND, height: FIELD },
  plant: { position: 'absolute', bottom: 0 },
  pressed: { transform: [{ scale: 0.95 }], transformOrigin: 'bottom' },
  // Wider than the plant, so its picture has room for the whole flower as it opens.
  lean: { flex: 1, marginTop: -14, marginHorizontal: -14, alignItems: 'center', transformOrigin: 'bottom' },
  stand: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
  stem: { width: 5, borderRadius: 3, backgroundColor: '#3F8350' },
  leaves: { position: 'absolute', bottom: 0 },
  head: { position: 'absolute', transformOrigin: 'bottom' },
});
