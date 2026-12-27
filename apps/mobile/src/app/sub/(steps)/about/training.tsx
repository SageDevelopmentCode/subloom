import { useRef } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { toggleTraining, TRAINING, type Training } from '@/lib/sub-options';
import { useQuestion } from '@/lib/use-question';

export default function TrainingQuestion() {
  const { account, saving, problem, answer } = useQuestion('training', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('training', { training: (account?.sub?.training ?? []) as Training[] });
  const errors = useErrors({ training: draft.training.length > 0 ? null : 'Pick what you have, or None yet.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { training: draft.training }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Do you have any training?"
      lead="It is fine if you don't."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="training" error={errors.error('training')}>
        <ChoiceTiles
          multiple
          minHeight={112}
          options={TRAINING}
          selected={draft.training}
          wrong={!!errors.error('training')}
          onPress={(value) => change({ training: toggleTraining(draft.training, value) })}
        />
      </Field>
    </QuestionScreen>
  );
}
