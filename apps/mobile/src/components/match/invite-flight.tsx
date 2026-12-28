import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Bee, BeeWings } from '@/components/art/bee';
import { CardGarden } from '@/components/art/card-garden';
import { Letter } from '@/components/art/letter';
import { PetalBurst } from '@/components/art/petals';
import { Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { progress } from '@/lib/opening';

/** The bee comes for the letter, picks it up, and hovers with it over the garden. In milliseconds. */
const COMES = [120, 760] as const;
const LIFTS = [860, 900] as const;
const LENGTH = 9000;

/** An invite on its way. It plays once, when the server has it, and ends as a picture that stays. */
export function InviteFlight() {
  const still = useReducedMotion();
  const clock = useSharedValue(still ? LENGTH : 0);
  const [lifted, setLifted] = useState(false);
  useEffect(() => {
    haptics.success();
    if (!still) clock.set(withTiming(LENGTH, { duration: LENGTH, easing: Easing.linear }));
    const timer = setTimeout(() => setLifted(true), LIFTS[0]);
    return () => clearTimeout(timer);
  }, [clock, still]);

  const bob = (t: number) => {
    'worklet';
    // It slows to a stop, so the end is as calm as the still picture.
    const left = Math.max(0, 1 - t / LENGTH);
    return 5 * Math.sin(t / 260) * Math.min(1, left * 3);
  };
  const letter = useAnimatedStyle(() => {
    const t = clock.get();
    const up = Easing.inOut(Easing.cubic)(progress(t, LIFTS));
    return {
      transform: [
        { translateX: 34 * up },
        { translateY: -46 * up + bob(t) * up },
        { rotate: `${-7 * (1 - up) + 4 * Math.sin(t / 420) * up * Math.max(0, 1 - t / LENGTH)}deg` },
      ],
    };
  });
  const bee = useAnimatedStyle(() => {
    const t = clock.get();
    const near = Easing.out(Easing.cubic)(progress(t, COMES));
    const up = Easing.inOut(Easing.cubic)(progress(t, LIFTS));
    return {
      transform: [
        { translateX: -210 * (1 - near) + 34 * up },
        { translateY: -70 * (1 - near) - 26 * Math.sin(near * Math.PI) - 46 * up + bob(t) },
        { rotate: `${10 * (1 - near) - 6 * Math.sin(up * Math.PI)}deg` },
      ],
    };
  });
  const wings = useAnimatedStyle(() => {
    const t = clock.get();
    return { transform: [{ scaleY: t >= LENGTH ? 1 : 0.72 + 0.28 * Math.sin(t / 17) }] };
  });

  return (
    <View style={styles.sky} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <CardGarden width="100%" height="100%" />
      <Animated.View style={[styles.letter, letter]}>
        <Letter width={96} height={67} />
      </Animated.View>
      <Animated.View style={[styles.bee, bee]}>
        <Animated.View style={[styles.wings, wings]}>
          <BeeWings width={42} height={30} />
        </Animated.View>
        <Bee width={68} height={51} />
      </Animated.View>
      {lifted && <PetalBurst count={6} spread={0.55} from={{ x: 178, y: 150 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { height: 210, overflow: 'hidden', borderRadius: Radius.big, backgroundColor: '#C3E4F6' },
  letter: { position: 'absolute', left: '50%', marginLeft: -48, bottom: 32 },
  // Its feet touch the top of the letter.
  bee: { position: 'absolute', left: '50%', marginLeft: -36, bottom: 88, height: 66, justifyContent: 'flex-end' },
  wings: { position: 'absolute', left: 9, top: -2, transformOrigin: 'bottom' },
});
