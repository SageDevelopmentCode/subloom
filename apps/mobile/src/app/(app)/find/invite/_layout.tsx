import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InviteSent } from '@/components/match/invite-sent';
import { BackButton } from '@/components/ui/button';
import { GardenProgress } from '@/components/ui/garden-progress';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { useSub } from '@/lib/finding';
import { InviteDraftProvider } from '@/lib/invite-draft';
import { firstName } from '@/lib/sub-options';

const PATHS = ['/find/invite', '/find/invite/reason', '/find/invite/message', '/find/invite/send'];

/** Asking a sub to join the bench, one question at a time. The flowers stay put while the questions slide past. */
export default function InviteLayout() {
  const insets = useSafeAreaInsets();
  // Another page can open over this one with an `id` of its own.
  const { id: now } = useGlobalSearchParams<{ id: string }>();
  const [id] = useState(now);
  const { sub, look } = useSub(id);
  const [sent, setSent] = useState<{ match: string; emailed: boolean } | null>(null);

  const at = PATHS.indexOf(usePathname()) + 1;
  // While another screen slides over this one the path is no longer a question. Keep showing the last.
  const [shown, setShown] = useState(at || 1);
  if (at && at !== shown) setShown(at);
  const step = at || shown;

  if (!sub) return <Screen header={<PlainHeader title="Invite" back="/find" />} />;
  if (sent) return <InviteSent name={firstName(sub.name)} {...sent} />;
  return (
    <InviteDraftProvider sub={sub} look={look} onSent={(match, emailed) => setSent({ match, emailed })}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <BackButton fallback="/find" />
          <View style={styles.progress}>
            <GardenProgress step={step} steps={PATHS.length} />
          </View>
          <Text type="smallHeavy" color="muted" maxFontSizeMultiplier={1.2} accessible={false}>
            {step} of {PATHS.length}
          </Text>
        </View>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
      </View>
    </InviteDraftProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  header: {
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    paddingHorizontal: Gutter,
    paddingBottom: 10,
  },
  progress: { flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
});
