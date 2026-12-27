import { useRef } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { EXPERIENCE, toggle, type Experience } from '@/lib/sub-options';
import { useQuestion } from '@/lib/use-question';

export default function ExperienceQuestion() {
  const { account, saving, problem, answer } = useQuestion('experience', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('experience', { experience: (account?.sub?.experience ?? []) as Experience[] });
  const errors = useErrors({ experience: draft.experience.length > 0 ? null : 'Pick at least one. Other is fine too.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { experience: draft.experience }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="What have you done with kids?"
      lead="Pick all that fit."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="experience" error={errors.error('experience')}>
        <ChoiceTiles
          multiple
          minHeight={112}
          options={EXPERIENCE}
          selected={draft.experience}
          wrong={!!errors.error('experience')}
          onPress={(value) => change({ experience: toggle(draft.experience, value) })}
        />
      </Field>
    </QuestionScreen>
  );
}
