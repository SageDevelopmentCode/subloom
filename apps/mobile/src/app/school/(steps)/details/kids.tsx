import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

const COUNTS = [
  { value: '1-10', label: '1 to 10' },
  { value: '11-20', label: '11 to 20' },
  { value: '21-40', label: '21 to 40' },
  { value: '41+', label: '41 or more' },
] as const;

type KidCount = (typeof COUNTS)[number]['value'];

export default function KidsQuestion() {
  const { account, saving, problem, answer } = useQuestion('kids');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('kids', { kids: (account?.school?.kid_count ?? null) as KidCount | null });
  const errors = useErrors({ kids: draft.kids ? null : 'Pick how many kids you have.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { kid_count: draft.kids }));
  }

  return (
    <QuestionScreen ref={screen} title="How many kids do you have?" problem={problem} busy={saving} onContinue={next}>
      <Field name="kids" error={errors.error('kids')}>
        <ChoiceRows
          options={COUNTS}
          selected={draft.kids}
          wrong={!!errors.error('kids')}
          onPress={(kids) => change({ kids })}
        />
      </Field>
    </QuestionScreen>
  );
}
