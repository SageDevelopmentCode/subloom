import { router, useNavigation } from 'expo-router';
import { useRef } from 'react';

import { TextLink } from '@/components/ui/button';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { checkOld, stepsLeft } from '@/lib/back-in';
import { changeBackIn, useBackIn } from '@/lib/back-in-store';
import { useErrors } from '@/lib/form';
import { formatPhone } from '@/lib/validate';

/** The email they lost, or their number when they don't remember it. */
export default function OldEmail() {
  const all = useBackIn();
  const screen = useRef<ScreenHandle>(null);
  const navigation = useNavigation();
  const { forgot, oldEmail, oldPhone } = all;
  const errors = useErrors({ old: checkOld(all) });

  function next() {
    if (!navigation.isFocused()) return;
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    router.push(stepsLeft(all)[0]);
  }

  return (
    <QuestionScreen
      ref={screen}
      title={forgot ? 'What is your phone number?' : 'Which email did you lose?'}
      lead={forgot ? 'The one on your account. We find you with it.' : 'The one you signed in with before.'}
      onContinue={next}
      extra={<TextLink label={forgot ? 'I know the email' : 'I do not remember it'} onPress={() => changeBackIn({ forgot: !forgot })} />}>
      {forgot ? (
        <TextField
          key="phone"
          name="old"
          label="Mobile number"
          value={oldPhone}
          onChangeText={(text) => changeBackIn({ oldPhone: formatPhone(text) })}
          onBlur={() => errors.leave('old', oldPhone)}
          error={errors.error('old')}
          autoFocus
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          placeholder="(555) 010-0142"
        />
      ) : (
        <TextField
          key="email"
          name="old"
          label="Old email"
          value={oldEmail}
          onChangeText={(text) => changeBackIn({ oldEmail: text })}
          onBlur={() => errors.leave('old', oldEmail)}
          error={errors.error('old')}
          autoFocus={!oldEmail}
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={next}
          placeholder="kim@example.com"
        />
      )}
    </QuestionScreen>
  );
}
