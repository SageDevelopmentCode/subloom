import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeEntry } from '@/components/code-entry';
import { PlainHeader } from '@/components/ui/screen';
import { Colors } from '@/constants/theme';
import { CURRENT, howItEnded, NEXT, readNewEmail } from '@/lib/email-swap';
import { markChanged } from '@/lib/just-changed';
import { report } from '@/lib/report';
import { clearDraft } from '@/lib/school-draft';
import { useSession } from '@/lib/session';

/** The code to the email they have now, and with `to` the one to the new email. */
export default function ChangeEmailCode() {
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const { to, sentAt } = useLocalSearchParams<{ to?: string; sentAt: string }>();
  // It changes while this is open.
  const [current] = useState(session?.user.email ?? '');

  async function goOn() {
    if (!to) return router.replace('/settings/email/new');
    if (howItEnded() === 'has_account') return router.dismissTo({ pathname: '/settings/email/new', params: { taken: to } });
    try {
      await readNewEmail();
    } catch (error) {
      // The email is changed all the same, and the next refresh brings it.
      report(error, 'reading the new email');
    }
    clearDraft('new-email');
    markChanged(['email']);
    router.dismissTo('/settings');
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <PlainHeader title="Change email" back="/settings" />
      <CodeEntry
        email={to ?? current}
        sentAt={Number(sentAt)}
        label={to ? 'Change my email' : 'Continue'}
        way={to ? NEXT : CURRENT}
        onAccepted={goOn}
        onChangeEmail={to ? () => router.dismissTo('/settings/email/new') : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.cream } });
