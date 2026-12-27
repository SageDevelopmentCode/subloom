import { router, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Badge } from '@/components/ui/card';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import type { Side } from '@/lib/account';
import { explain } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { report } from '@/lib/report';
import { codeSent, useDraft, waitingCode } from '@/lib/school-draft';
import { useSession } from '@/lib/session';
import { requestCode, WAIT_SECONDS } from '@/lib/use-email-code';
import { checkEmail } from '@/lib/validate';

export function EmailQuestion({ side }: { side: Side }) {
  const { session } = useSession();
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('email', { email: '' });
  const navigation = useNavigation();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Someone who comes back here after proving their email sees it, but can't change it.
  const confirmed = session?.user.email;
  const errors = useErrors({ email: confirmed ? null : checkEmail(draft.email) });

  async function next() {
    // A second quick press comes before `sending` shows, or while the next screen is sliding in.
    if (busy.current || !navigation.isFocused()) return;
    if (confirmed) return router.push(`/${side}/account/name`);
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);

    setProblem(null);
    const email = draft.email.trim();
    const waiting = waitingCode();
    // Supabase sends one email a minute, so a quick trip back here goes on with the code they have.
    const justSent = waiting?.email === email && Date.now() - waiting.sentAt < WAIT_SECONDS * 1000;
    if (!justSent) {
      busy.current = true;
      setSending(true);
      try {
        await requestCode(email);
        codeSent(email);
      } catch (error) {
        report(error, 'sending a sign-up code', { typedEmail: email });
        return setProblem(explain(error));
      } finally {
        busy.current = false;
        setSending(false);
      }
    }
    router.push(`/${side}/account/code`);
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What is your email?"
      lead={confirmed ? 'You are signed in with this one.' : 'We send you a code. No password to remember.'}
      problem={problem}
      busy={sending}
      busyLabel="Sending your code"
      onContinue={next}
      smallPrint={
        !confirmed && (
          <Text type="small" style={styles.center}>
            New here or coming back, start the same way.
          </Text>
        )
      }>
      <TextField
        name="email"
        label="Email"
        value={confirmed ?? draft.email}
        onChangeText={(email) => {
          change({ email });
          setProblem(null);
        }}
        onBlur={() => errors.leave('email', draft.email)}
        error={errors.error('email')}
        editable={!confirmed && !sending}
        trailing={confirmed ? <Badge label="Confirmed" tone="done" /> : undefined}
        autoFocus={!confirmed}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={next}
        placeholder={side === 'sub' ? 'sam@example.com' : 'kim@example.com'}
      />
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
