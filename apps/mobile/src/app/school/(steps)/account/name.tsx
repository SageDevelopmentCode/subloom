import { useRef } from 'react';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { saveProfile } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';
import { checkName } from '@/lib/validate';

export default function NameQuestion() {
  const { account, saving, problem, answer } = useQuestion('name');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('name', { name: account?.profile.full_name ?? '' });
  const errors = useErrors({ name: checkName(draft.name) });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveProfile(current.profile.id, { role: 'school', full_name: draft.name.trim() }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What is your name?"
      lead="As it shows on your ID."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <TextField
        name="name"
        label="Full name"
        value={draft.name}
        onChangeText={(name) => change({ name })}
        onBlur={() => errors.leave('name', draft.name)}
        error={errors.error('name')}
        autoFocus
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={next}
        maxLength={120}
      />
    </QuestionScreen>
  );
}
