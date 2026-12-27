import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { AGE_GROUPS, toggle, type AgeGroup } from '@/lib/sub-options';
import { useQuestion } from '@/lib/use-question';

export default function AgesQuestion() {
  const { account, saving, problem, answer } = useQuestion('age-groups', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('age-groups', { ages: (account?.sub?.age_groups ?? []) as AgeGroup[] });
  const errors = useErrors({ ages: draft.ages.length > 0 ? null : 'Pick at least one age.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { age_groups: draft.ages }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Which ages do you enjoy?"
      lead="Pick all that fit."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="ages" error={errors.error('ages')}>
        <ChoiceRows
          options={AGE_GROUPS}
          selected={draft.ages}
          wrong={!!errors.error('ages')}
          onPress={(value) => change({ ages: toggle(draft.ages, value) })}
        />
      </Field>
    </QuestionScreen>
  );
}
