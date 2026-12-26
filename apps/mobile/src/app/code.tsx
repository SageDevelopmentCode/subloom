import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeEntry } from '@/components/code-entry';
import { BackButton } from '@/components/ui/button';
import { Colors, Gutter } from '@/constants/theme';
import { land } from '@/lib/land';
import { landing } from '@/lib/next-route';
import { useSession } from '@/lib/session';

/** The code for signing back in. It then goes to where they left off. */
export default function CodeScreen() {
  const { email, sentAt } = useLocalSearchParams<{ email: string; sentAt: string }>();
  const { refresh } = useSession();
  const insets = useSafeAreaInsets();
  if (!email) return <Redirect href="/sign-in" />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.back}>
        <BackButton fallback="/sign-in" />
      </View>
      <CodeEntry
        email={email}
        sentAt={Number(sentAt)}
        label="Sign in"
        onAccepted={async () => land(landing(await refresh()))}
        onChangeEmail={() => router.dismissTo('/sign-in')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  back: { flexDirection: 'row', paddingTop: 4, paddingHorizontal: Gutter, paddingBottom: 14 },
});
