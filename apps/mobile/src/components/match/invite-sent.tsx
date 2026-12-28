import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { InviteFlight } from '@/components/match/invite-flight';
import { Button, TextLink } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { emailMatch } from '@/lib/match-api';
import { report } from '@/lib/report';

/** The invite is on its way: what happens now, and where to go next. */
export function InviteSent({ name, match, emailed: first }: { name: string; match: string; emailed: boolean }) {
  const [emailed, setEmailed] = useState(first);
  const [sending, setSending] = useState(false);
  const [again, setAgain] = useState<string | null>(null);

  async function email() {
    setSending(true);
    setAgain(null);
    try {
      await emailMatch(match, 'invite');
      setEmailed(true);
      haptics.success();
    } catch (error) {
      report(error, 'emailing an invite again');
      setAgain(explainBriefly(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label="Keep looking" onPress={() => router.dismissTo('/find')} />
          <Button
            kind="secondary"
            label="See the invite"
            onPress={() => {
              router.dismissTo('/find');
              router.push({ pathname: '/chat/[id]', params: { id: match } });
            }}
          />
        </>
      }>
      <View style={styles.sent}>
        <InviteFlight />
        <View style={styles.words} accessible accessibilityLiveRegion="polite">
          <Text type="title" style={[styles.center, styles.big]}>
            Your invite is on its way
          </Text>
          <Text type="lead" color="muted" style={styles.center}>
            {emailed ? `We emailed ${name}. They have 5 days to answer, and we will email you when they do.` : `${name} will see it in the app. They have 5 days to answer.`}
          </Text>
        </View>
        {!emailed && (
          <View style={styles.email}>
            {again && <Problem>{again}</Problem>}
            <Note icon="alert" color={Colors.waitInk}>{`The email to ${name} did not go out.`}</Note>
            <TextLink label="Send the email again" busyLabel="Sending" busy={sending} onPress={email} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  sent: { flexGrow: 1, justifyContent: 'center', gap: 24, paddingTop: 12 },
  words: { gap: 8 },
  big: { fontSize: 30, lineHeight: 38 },
  email: { gap: 6 },
});
