import { router } from 'expo-router';
import { useRef } from 'react';
import { Keyboard } from 'react-native';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { checkPublicWords } from '@/lib/contact';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useInviteDraft } from '@/lib/invite-draft';
import { MESSAGE_MAX } from '@/lib/match';

/** The hello is already written from their answers, so this can be one tap. */
export default function InviteMessage() {
  const { name, message, setMessage } = useInviteDraft();
  const screen = useRef<ScreenHandle>(null);
  const { error, leave, submit } = useErrors({ message: checkPublicWords(message, 'Write a short hello.') });

  function next() {
    const wrong = submit();
    if (!wrong) {
      Keyboard.dismiss();
      return router.push('/find/invite/send');
    }
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen ref={screen} title={`Say hello to ${name}`} lead="We wrote this from your answers. Change it if you like." onContinue={next}>
      <TextField
        name="message"
        label="Your message"
        aside={MESSAGE_MAX - message.length < 60 ? `${MESSAGE_MAX - message.length} left` : undefined}
        value={message}
        onChangeText={setMessage}
        onBlur={() => leave('message', message)}
        error={error('message')}
        maxLength={MESSAGE_MAX}
        multiline
        scrollEnabled={false}
      />
    </QuestionScreen>
  );
}
