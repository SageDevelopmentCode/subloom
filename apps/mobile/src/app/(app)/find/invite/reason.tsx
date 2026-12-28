import { router } from 'expo-router';
import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useInviteDraft } from '@/lib/invite-draft';
import { REASONS } from '@/lib/match';
import { toggle } from '@/lib/sub-options';

export default function InviteReason() {
  const { name, reasons, setReasons } = useInviteDraft();
  const screen = useRef<ScreenHandle>(null);
  const { error, submit } = useErrors({ reasons: reasons.length === 0 ? 'Pick at least one.' : null });

  function next() {
    const wrong = submit();
    if (!wrong) return router.push('/find/invite/message');
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen ref={screen} title="What do you need help with?" lead={`So ${name} knows what to expect. Pick one or both.`} onContinue={next}>
      <Field name="reasons" error={error('reasons')}>
        <ChoiceRows options={REASONS} selected={reasons} onPress={(reason) => setReasons(toggle(reasons, reason))} wrong={!!error('reasons')} />
      </Field>
    </QuestionScreen>
  );
}
