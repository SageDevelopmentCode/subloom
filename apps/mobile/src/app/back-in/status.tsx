import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RestingHero } from '@/components/art/resting-scene';
import { WateredBud } from '@/components/art/watered-bud';
import { Steps } from '@/components/safety/steps';
import { BackButton, Button } from '@/components/ui/button';
import { Note, Problem, SlimCallout } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { AGAIN, backInSteps, isOpen, standingWords, type Standing } from '@/lib/back-in';
import { forgetPhotos, look } from '@/lib/back-in-api';
import { backIn, changeBackIn, clearBackIn, useBackIn } from '@/lib/back-in-store';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { clearSent, justSent } from '@/lib/just-sent';
import { report } from '@/lib/report';
import { requestCode } from '@/lib/use-email-code';
import { useNow } from '@/lib/use-now';

/** How often it looks by itself while someone watches. */
const EVERY = 15_000;

/** Where the request is, for someone who is signed out. It moves on by itself. */
export default function BackInStatus() {
  const { standing } = useBackIn();
  const insets = useSafeAreaInsets();
  // Read once, then cleared, so the water runs for this send only.
  const [waters] = useState(justSent);
  useEffect(clearSent, []);
  useEffect(() => {
    // The page before this one still shows them while it slides away.
    const timer = setTimeout(() => backIn().standing && forgetPhotos(), 1200);
    return () => clearTimeout(timer);
  }, []);
  if (!standing) return <Redirect href="/sign-in" />;
  return (
    <View style={styles.fill}>
      {/* A new answer brings its own picture. */}
      <Standings key={standing.state} standing={standing} waters={waters} />
      <View style={[styles.back, { top: insets.top + 4 }]}>
        <BackButton fallback="/sign-in" />
      </View>
    </View>
  );
}

function Standings({ standing, waters }: { standing: Standing; waters: boolean }) {
  const now = useNow();
  const { state, new_email } = standing;
  const open = isOpen(standing);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { title, line } = standingWords(standing, now);

  const check = useCallback(async () => {
    try {
      const { state: next } = await look();
      // Only a yes is good news.
      if (next === 'done' && state !== 'done') haptics.success();
      setProblem(null);
      // eslint-disable-next-line no-restricted-syntax -- It is thrown on, and whoever called reports it.
    } catch (error) {
      // Answered long ago, and forgotten since.
      if ((error as { hint?: string } | null)?.hint === 'back_in_gone') return clearBackIn();
      throw error;
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      const quietly = () => void check().catch((error) => report(error, 'looking where a request to get back in is'));
      quietly();
      // After our answer, one look is enough.
      const timer = open ? setInterval(quietly, EVERY) : undefined;
      const listener = AppState.addEventListener('change', (app) => app === 'active' && quietly());
      return () => {
        clearInterval(timer);
        listener.remove();
      };
    }, [open, check])
  );

  /** For pulling down. They asked, so say so when it doesn't work. */
  async function pull() {
    setRefreshing(true);
    try {
      await check();
    } catch (error) {
      report(error, 'looking where a request to get back in is');
      setProblem(explainBriefly(error));
    } finally {
      setRefreshing(false);
    }
  }

  async function sendCode() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await requestCode(new_email);
      router.push({ pathname: '/code', params: { email: new_email, sentAt: Date.now() } });
    } catch (error) {
      report(error, 'sending a code to a new email');
      setProblem(explainBriefly(error));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  /** What they typed stays. Everything else is asked again. */
  function tryAgain() {
    changeBackIn(AGAIN);
    router.dismissTo('/sign-in');
    router.push('/back-in/old');
  }

  return (
    <Screen
      hero={open ? <WateredBud waters={waters && state === 'waiting'} /> : <RestingHero />}
      gap={16}
      refreshControl={open ? <RefreshControl refreshing={refreshing} tintColor={Colors.leaf} colors={[Colors.leaf]} onRefresh={pull} /> : undefined}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {state === 'done' && <Button label="Send my code" busyLabel="Sending" busy={busy} onPress={sendCode} />}
          {state === 'no' && (
            <>
              <Button label="Try again" onPress={tryAgain} />
              <Button
                kind="secondary"
                label="Sign in another way"
                onPress={() => {
                  clearBackIn();
                  router.dismissTo('/sign-in');
                }}
              />
            </>
          )}
          {state === 'waiting' && (
            <SlimCallout icon="phone" end="We call you" spoken="Keep your phone close. We call the number on your account.">
              Keep your phone close
            </SlimCallout>
          )}
        </>
      }>
      <View style={styles.heading}>
        <Text type="title" style={styles.center}>
          {title}
        </Text>
        <Text type="lead" color="muted" style={styles.center}>
          {line}
        </Text>
      </View>
      {state === 'no' ? (
        <View style={styles.notes}>
          <Text type="strong">What helps the next time</Text>
          <Note icon="camera">Sharp photos in good light, with every corner showing</Note>
          <Note icon="phone">Being able to answer the phone number on your account</Note>
          <Note icon="bin" color="#245A3C">
            The photos you sent are deleted within 7 days
          </Note>
        </View>
      ) : (
        <Steps steps={backInSteps(standing, now)} />
      )}
      {(state === 'waiting' || state === 'soon') && (
        <Text type="note" style={styles.center}>
          You can close the app. We also write to {new_email}.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: { position: 'absolute', left: Gutter },
  center: { textAlign: 'center' },
  heading: { gap: 5 },
  notes: { gap: 12 },
});
