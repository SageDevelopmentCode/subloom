import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WelcomeScene } from '@/components/art/welcome-scene';
import { BackButton, Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Hero, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { Gutter } from '@/constants/theme';
import { explain } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { report } from '@/lib/report';
import { requestCode } from '@/lib/use-email-code';
import { checkEmail } from '@/lib/validate';

export default function SignInScreen() {
  const screen = useRef<ScreenHandle>(null);
  const [email, setEmail] = useState('');
  const navigation = useNavigation();
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const errors = useErrors({ email: checkEmail(email) });

  async function send() {
    // A second quick press comes before `busy` shows, or while the next screen is sliding in.
    if (sending.current || !navigation.isFocused()) return;
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);

    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await requestCode(email);
      router.push({ pathname: '/code', params: { email: email.trim(), sentAt: Date.now() } });
    } catch (error) {
      report(error, 'sending a sign-in code', { typedEmail: email });
      setProblem(explain(error).replace('Your answers are safe. ', ''));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen
      ref={screen}
      hero={
        <Hero scene={WelcomeScene} ratio={402 / 150}>
          <View style={styles.header}>
            <BackButton fallback="/start" />
            <Text type="screenTitle" style={styles.title}>
              Welcome back
            </Text>
          </View>
        </Hero>
      }
      gap={22}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send my code" busyLabel="Sending" busy={busy} onPress={send} />
        </>
      }
      belowFooter={
        <Button kind="secondary" label="Create an account" onPress={() => router.dismissTo('/start')} />
      }>
      <Text type="lead" color="muted" style={styles.center}>
        We email you a code. No password.
      </Text>
      <TextField
        name="email"
        label="Email"
        value={email}
        onChangeText={setEmail}
        onBlur={() => errors.leave('email', email)}
        error={errors.error('email')}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        submitBehavior="submit"
        onSubmitEditing={send}
        placeholder="kim@example.com"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4, paddingHorizontal: Gutter },
  title: { flex: 1 },
  center: { textAlign: 'center' },
});
