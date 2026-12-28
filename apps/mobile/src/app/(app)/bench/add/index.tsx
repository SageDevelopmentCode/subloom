import { useRef } from 'react';
import { Keyboard } from 'react-native';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useKnownDraft } from '@/lib/known-draft';
import { useMatches } from '@/lib/matches';
import { useSession } from '@/lib/session';
import { useNextPage } from '@/lib/use-next-page';
import { checkKnownEmail } from '@/lib/validate';

export default function AddWho() {
  const { session } = useSession();
  const { invites } = useMatches();
  const { name, setName, email, setEmail } = useKnownDraft();
  const screen = useRef<ScreenHandle>(null);
  const second = useRef<TextInputRef>(null);
  const open = useNextPage();
  // An email that did not go out can be sent again from here.
  const asked = invites.filter(({ emailed_at }) => emailed_at).map((invite) => invite.email);
  const { error, leave, submit } = useErrors({
    name: name.trim().length >= 2 ? null : 'Enter their name.',
    email: checkKnownEmail(email, session?.user.email, asked),
  });

  function next() {
    const wrong = submit();
    if (!wrong) {
      Keyboard.dismiss();
      return open('/bench/add/knows');
    }
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Who would you like to add?"
      lead="Someone you know already. They get an email and join for free."
      onContinue={next}>
      <TextField
        name="name"
        label="Name"
        value={name}
        onChangeText={setName}
        onBlur={() => leave('name', name)}
        error={error('name')}
        autoFocus
        placeholder="First and last name"
        autoCapitalize="words"
        autoCorrect={false}
        // The phone would offer the school's own name and email.
        autoComplete="off"
        textContentType="none"
        maxLength={80}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => second.current?.focus()}
      />
      <TextField
        ref={second}
        name="email"
        label="Email"
        value={email}
        onChangeText={setEmail}
        onBlur={() => leave('email', email)}
        error={error('email')}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="none"
        maxLength={254}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={next}
      />
    </QuestionScreen>
  );
}
