import { Stack, useGlobalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InviteSent } from '@/components/match/invite-sent';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { StepsHeader } from '@/components/ui/steps-header';
import { Colors } from '@/constants/theme';
import { useSub } from '@/lib/finding';
import { InviteDraftProvider } from '@/lib/invite-draft';
import { firstName } from '@/lib/sub-options';
import { usePathStep } from '@/lib/use-path-step';

const PATHS = ['/find/invite', '/find/invite/reason', '/find/invite/message', '/find/invite/send'];

/** Asking a sub to join the bench, one question at a time. The flowers stay put while the questions slide past. */
export default function InviteLayout() {
  const insets = useSafeAreaInsets();
  // Another page can open over this one with an `id` of its own.
  const { id: now } = useGlobalSearchParams<{ id: string }>();
  const [id] = useState(now);
  const { sub, look } = useSub(id);
  const [sent, setSent] = useState<{ match: string; emailed: boolean } | null>(null);

  const step = usePathStep(PATHS);

  if (!sub) return <Screen header={<PlainHeader title="Invite" back="/find" />} />;
  if (sent) return <InviteSent name={firstName(sub.name)} {...sent} />;
  return (
    <InviteDraftProvider sub={sub} look={look} onSent={(match, emailed) => setSent({ match, emailed })}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <StepsHeader step={step} steps={PATHS.length} fallback="/find" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
      </View>
    </InviteDraftProvider>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.cream } });
