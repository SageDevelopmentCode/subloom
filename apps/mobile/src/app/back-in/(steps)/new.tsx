import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';

import { TextLink } from '@/components/ui/button';
import { Callout } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { checkNew, isProven, same, stepsLeft } from '@/lib/back-in';
import { NEW_EMAIL } from '@/lib/back-in-api';
import { backIn, changeBackIn, useBackIn } from '@/lib/back-in-store';
import { explain } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { report } from '@/lib/report';
import { WAIT_SECONDS } from '@/lib/use-email-code';

/** The email they sign in with from now on. */
export default function NewEmail() {
  const all = useBackIn();
  // They proved it, and it is the email of another account.
  const { taken } = useLocalSearchParams<{ taken?: string }>();
  const screen = useRef<ScreenHandle>(null);
  const navigation = useNavigation();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { newEmail } = all;
  const inUse = same(taken ?? null, newEmail);
  const errors = useErrors({ email: checkNew(all) });

  async function next() {
    // A second quick press comes before `sending` shows, or while the next screen is sliding in.
    if (busy.current || !navigation.isFocused()) return;
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    if (isProven(all)) return router.push(stepsLeft(all)[0]);

    setProblem(null);
    const email = newEmail.trim();
    // A quick trip back here goes on with the code they have.
    const { code } = backIn();
    if (!(same(code?.email ?? null, email) && Date.now() - code!.at < WAIT_SECONDS * 1000)) {
      busy.current = true;
      setSending(true);
      try {
        await NEW_EMAIL.send(email);
      } catch (error) {
        report(error, 'sending a code to a new email');
        return setProblem(explain(error));
      } finally {
        busy.current = false;
        setSending(false);
      }
    }
    router.push('/back-in/code');
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What is your new email?"
      lead="One you can open right now. We send a code."
      problem={problem}
      busy={sending}
      busyLabel="Sending your code"
      extra={inUse && <TextLink label="Sign in with this email" onPress={() => router.dismissTo({ pathname: '/sign-in', params: { email: newEmail.trim() } })} />}
      onContinue={next}>
      <TextField
        name="email"
        label="New email"
        value={newEmail}
        onChangeText={(text) => {
          changeBackIn({ newEmail: text });
          setProblem(null);
        }}
        onBlur={() => errors.leave('email', newEmail)}
        error={errors.error('email')}
        editable={!sending}
        autoFocus={!newEmail}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={next}
        placeholder="kim.new@example.com"
      />
      {inUse && <Callout icon="mail">This email has an account already. Sign in with it, or use another one here.</Callout>}
    </QuestionScreen>
  );
}
