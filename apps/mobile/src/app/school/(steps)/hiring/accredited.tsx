import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

const ACCREDITED = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
  { value: 'unsure', label: 'Not sure' },
] as const;

type Accredited = (typeof ACCREDITED)[number]['value'];

export default function AccreditedQuestion() {
  const { account, saving, problem, answer } = useQuestion('accredited');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('accredited', {
    accredited: (account?.school?.accreditation ?? null) as Accredited | null,
  });
  const errors = useErrors({ accredited: draft.accredited ? null : 'Pick one. Not sure is fine.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { accreditation: draft.accredited }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Is your school accredited?"
      lead="It changes which checks Texas lets you run."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="accredited" error={errors.error('accredited')}>
        <ChoiceRows
          options={ACCREDITED}
          selected={draft.accredited}
          wrong={!!errors.error('accredited')}
          onPress={(accredited) => change({ accredited })}
        />
      </Field>
    </QuestionScreen>
  );
}
