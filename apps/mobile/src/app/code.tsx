import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IntroSheet } from '@/components/back-in/intro-sheet';
import { CodeEntry } from '@/components/code-entry';
import { BackButton } from '@/components/ui/button';
import { Colors, Gutter } from '@/constants/theme';
import { same } from '@/lib/back-in';
import { backIn, clearBackIn } from '@/lib/back-in-store';
import { land } from '@/lib/land';
import { fetchMatches } from '@/lib/match-api';
import { landing } from '@/lib/next-route';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { useBackInOffer } from '@/lib/use-back-in-offer';

/** The code for signing back in. It then goes to where they left off. */
export default function CodeScreen() {
  const { email, sentAt } = useLocalSearchParams<{ email: string; sentAt: string }>();
  const { refresh } = useSession();
  const insets = useSafeAreaInsets();
  const offered = useBackInOffer();
  const [asking, setAsking] = useState(false);
  if (!email) return <Redirect href="/sign-in" />;

  async function open() {
    const account = await refresh();
    const { id, standing } = backIn();
    if (!account || !same(email, standing?.new_email ?? null)) return land(landing(account));
    // Their first time in with the new email. The gate comes before everything else.
    const bench = account.profile.role ? await benchSize() : 0;
    clearBackIn();
    Keyboard.dismiss();
    router.dismissTo('/start');
    router.replace({ pathname: '/back-in/welcome', params: { request: id ?? '', bench } });
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.back}>
        <BackButton fallback="/sign-in" />
      </View>
      <CodeEntry
        email={email}
        sentAt={Number(sentAt)}
        label="Sign in"
        onAccepted={open}
        onChangeEmail={() => router.dismissTo('/sign-in')}
        onCannotOpen={offered ? () => setAsking(true) : undefined}
      />
      <IntroSheet open={asking} oldEmail={email} onClose={() => setAsking(false)} />
    </View>
  );
}

/** A flower for each one. Not knowing how many is no reason to keep someone out. */
async function benchSize(): Promise<number> {
  try {
    return (await fetchMatches()).filter(({ status }) => status === 'bench').length;
  } catch (error) {
    report(error, 'counting the flowers behind the gate');
    return 0;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  back: { flexDirection: 'row', paddingTop: 4, paddingHorizontal: Gutter, paddingBottom: 14 },
});
