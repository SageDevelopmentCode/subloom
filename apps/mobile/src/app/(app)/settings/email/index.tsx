import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IntroSheet } from '@/components/back-in/intro-sheet';
import { Steps } from '@/components/safety/steps';
import { Button, TextLink } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { isOpen } from '@/lib/back-in';
import { useBackIn } from '@/lib/back-in-store';
import { CURRENT } from '@/lib/email-swap';
import { explainBriefly } from '@/lib/errors';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';

/** What changing the email does, before it starts. */
export default function ChangeEmail() {
  const { session } = useSession();
  const email = session?.user.email ?? '';
  const navigation = useNavigation();
  const { standing } = useBackIn();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    if (busy.current || !navigation.isFocused()) return;
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      await CURRENT.send(email);
      router.push({ pathname: '/settings/email/code', params: { sentAt: Date.now() } });
    } catch (error) {
      report(error, 'sending a code to change an email');
      setProblem(explainBriefly(error));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Screen
      gap={16}
      header={<PlainHeader title="Change email" back="/settings" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <TextLink label="I cannot open this email" onPress={() => (isOpen(standing) ? router.push('/back-in/status') : setAsking(true))} />
          <Button label="Send a code" busyLabel="Sending" busy={sending} onPress={start} />
        </>
      }>
      <Steps
        steps={[
          { title: 'A code to the email you have now', line: email, state: 'now' },
          { title: 'A code to your new email', line: 'So we know that one works', state: 'later' },
          { title: 'It changes right away', line: 'From then on you sign in with it', state: 'later' },
        ]}
      />
      <View style={styles.notes}>
        <Note icon="mobile">Your other phones are signed out</Note>
        <Note icon="mail">We tell the old email, in case it was not you</Note>
      </View>
      <IntroSheet open={asking} oldEmail={email} onClose={() => setAsking(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({ notes: { gap: 12 } });
