import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Callout, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { same } from '@/lib/back-in';
import { NEXT } from '@/lib/email-swap';
import { explainBriefly } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { useDraft } from '@/lib/school-draft';
import { checkEmail } from '@/lib/validate';

export default function ChangeEmailNew() {
  const { session } = useSession();
  const { taken } = useLocalSearchParams<{ taken?: string }>();
  const screen = useRef<ScreenHandle>(null);
  const navigation = useNavigation();
  const busy = useRef(false);
  const [draft, change] = useDraft('new-email', { email: '' });
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { email } = draft;
  const errors = useErrors({ email: checkEmail(email) ?? (same(email, session?.user.email ?? null) ? 'That is the email you have now.' : null) });

  async function next() {
    if (busy.current || !navigation.isFocused()) return;
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    busy.current = true;
    setSending(true);
    setProblem(null);
    try {
      await NEXT.send(email.trim());
      router.push({ pathname: '/settings/email/code', params: { to: email.trim(), sentAt: Date.now() } });
    } catch (error) {
      report(error, 'sending a code to a new email');
      setProblem(explainBriefly(error));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <Screen
      ref={screen}
      gap={18}
      header={<PlainHeader title="New email" back="/settings" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Send a code" busyLabel="Sending" busy={sending} onPress={next} />
        </>
      }>
      <Text type="lead" color="muted">
        One you can open right now.
      </Text>
      <TextField
        name="email"
        label="New email"
        value={email}
        onChangeText={(text) => {
          change({ email: text });
          setProblem(null);
        }}
        onBlur={() => errors.leave('email', email)}
        error={errors.error('email')}
        editable={!sending}
        autoFocus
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
      {same(taken ?? null, email) && <Callout icon="mail">This email has an account already. Use another one.</Callout>}
    </Screen>
  );
}
