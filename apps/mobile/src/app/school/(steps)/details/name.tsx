import { useRef } from 'react';

import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';
import { checkSchoolName } from '@/lib/validate';

export default function SchoolNameQuestion() {
  const { account, saving, problem, answer } = useQuestion('school-name');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('school-name', { name: account?.school?.name ?? '' });
  const errors = useErrors({ name: checkSchoolName(draft.name) });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { name: draft.name.trim() }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What is your school called?"
      problem={problem}
      busy={saving}
      onContinue={next}>
      <TextField
        name="name"
        label="School name"
        value={draft.name}
        onChangeText={(name) => change({ name })}
        onBlur={() => errors.leave('name', draft.name)}
        error={errors.error('name')}
        autoFocus
        // The phone would offer details from the person's own contact card, which are often not the school's.
        autoComplete="off"
        textContentType="none"
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={next}
        placeholder="Oak Street School"
        maxLength={160}
      />
    </QuestionScreen>
  );
}
