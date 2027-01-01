import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OpeningScene } from '@/components/opening-scene';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Colors, Gutter } from '@/constants/theme';
import { explain } from '@/lib/errors';
import { land, landSignedOut } from '@/lib/land';
import { landing } from '@/lib/next-route';
import { markOpeningSeen, openingSeen } from '@/lib/opening-seen';
import { useSession } from '@/lib/session';
import { soft } from '@/lib/soft';

/** The opening animation. It then sends each person to where they left off. */
export default function OpeningScreen() {
  const { account, isLoading, loadError, refresh } = useSession();
  const insets = useSafeAreaInsets();
  const [version] = useState<'full' | 'short'>(() => (openingSeen() ? 'short' : 'full'));
  const [playing, setPlaying] = useState(false);
  const [played, setPlayed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const finish = useCallback(() => setPlayed(true), []);

  useEffect(() => {
    if (played) markOpeningSeen();
  }, [played]);

  const ready = played && !isLoading && !loadError;
  useEffect(() => {
    if (!ready) return;
    if (account) land(landing(account));
    else landSignedOut();
    // Landing replaces this screen, so it only ever happens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  async function retry() {
    setRetrying(true);
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and loadError shows it.
    await refresh().catch(() => {});
    setRetrying(false);
  }

  return (
    <Pressable
      style={styles.sky}
      onLayout={() => {
        // The clock starts here, so none of it is lost behind the launch screen.
        SplashScreen.hide();
        setPlaying(true);
      }}
      onPress={finish}
      accessibilityLabel="Subloom">
      <OpeningScene version={version} playing={playing} onEnd={finish} />

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {!!loadError && (
          <>
            <Problem>{explain(loadError)}</Problem>
            <Button label="Try again" busyLabel="Trying" busy={retrying} onPress={retry} />
          </>
        )}
        {played && isLoading && (
          <Animated.View entering={soft(FadeIn.delay(600))}>
            <ActivityIndicator color={Colors.leafDark} accessibilityLabel="Loading" />
          </Animated.View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sky: { flex: 1, backgroundColor: Colors.sky },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: Gutter },
});
