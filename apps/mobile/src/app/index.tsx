import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, Keyframe, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { SplashScene } from '@/components/art/splash-scene';
import { Wordmark } from '@/components/art/wordmark';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Colors, Gutter } from '@/constants/theme';
import { explain } from '@/lib/errors';
import { landing } from '@/lib/next-route';
import { useSession } from '@/lib/session';
import { land } from '@/lib/land';

const FLOWER = 180;
const PETAL =
  'M0 0C9.9 -10.6 18 -25 18 -33.6C18 -44.2 9 -48 0 -48C-9 -48 -18 -44.2 -18 -33.6C-18 -25 -9.9 -10.6 0 0z';

const grow = new Keyframe({
  from: { opacity: 0, transform: [{ scale: 0.2 }] },
  to: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.bezier(0.3, 1.5, 0.6, 1) },
});
const stepIn = new Keyframe({
  from: { opacity: 0, transform: [{ translateX: 46 }, { translateY: -40 }, { rotate: '50deg' }] },
  60: { opacity: 1, transform: [{ translateX: 6 }, { translateY: -5 }, { rotate: '7deg' }] },
  to: { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }], easing: Easing.out(Easing.back(1.4)) },
});

/** The opening animation. It then sends each person to where they left off. */
export default function OpeningScreen() {
  const { account, isLoading, loadError, refresh } = useSession();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const [played, setPlayed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setPlayed(true), still ? 500 : 2100);
    return () => clearTimeout(timer);
  }, [still]);

  const ready = played && !isLoading && !loadError;
  useEffect(() => {
    if (ready) land(landing(account));
    // Landing replaces this screen, so it only ever happens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  async function retry() {
    setRetrying(true);
    await refresh().catch(() => {});
    setRetrying(false);
  }

  return (
    <Pressable
      style={styles.sky}
      onLayout={() => SplashScreen.hide()}
      onPress={() => setPlayed(true)}
      accessibilityLabel="Subloom">
      <SplashScene width={width} height={(width * 350) / 402} style={styles.scene} />
      <View style={[styles.brand, { paddingTop: height * 0.18 }]}>
        <View style={styles.flower}>
          {[0, 120, 180, 240, 300].map((turn, i) => (
            <Animated.View key={turn} entering={grow.duration(500).delay(i * 110)} style={StyleSheet.absoluteFill}>
              <Petal turn={turn} color={Colors.leaf} />
            </Animated.View>
          ))}
          <Animated.View entering={stepIn.duration(800).delay(750)} style={StyleSheet.absoluteFill}>
            <Petal turn={60} color="#FFC02E" x={68.5} y={55} />
          </Animated.View>
          <Svg viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
            <Circle cx="60" cy="60" r="9.5" fill={Colors.sky} />
          </Svg>
        </View>
        <Animated.View entering={FadeInDown.duration(600).delay(1350)}>
          <Wordmark width={260} height={(260 * 103) / 553} />
        </Animated.View>
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {!!loadError && (
          <>
            <Problem>{explain(loadError)}</Problem>
            <Button label="Try again" busyLabel="Trying" busy={retrying} onPress={retry} />
          </>
        )}
        {played && isLoading && (
          <Animated.View entering={FadeIn.delay(600)}>
            <ActivityIndicator color={Colors.leafDark} accessibilityLabel="Loading" />
          </Animated.View>
        )}
      </View>
    </Pressable>
  );
}

function Petal({ turn, color, x = 60, y = 60 }: { turn: number; color: string; x?: number; y?: number }) {
  return (
    <Svg viewBox="0 0 120 120" width={FLOWER} height={FLOWER}>
      <Path d={PETAL} fill={color} transform={`translate(${x} ${y}) rotate(${turn})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  sky: { flex: 1, backgroundColor: Colors.sky },
  scene: { position: 'absolute', bottom: 0 },
  brand: { alignItems: 'center', gap: 18 },
  flower: { width: FLOWER, height: FLOWER },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: Gutter },
});
