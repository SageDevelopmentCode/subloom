import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { MILES } from '@/lib/sub-options';
import { useQuestion } from '@/lib/use-question';

type Miles = (typeof MILES)[number]['value'];

export default function MilesQuestion() {
  const { account, saving, problem, answer } = useQuestion('miles', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const saved = account?.sub?.miles;
  const [draft, change] = useDraft('miles', { miles: (saved ? String(saved) : null) as Miles | null });
  const errors = useErrors({ miles: draft.miles ? null : 'Pick how far you will go.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { miles: Number(draft.miles) }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="How far will you go?"
      lead={`From ${account?.sub?.zip ?? 'your ZIP code'}, one way.`}
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="miles" error={errors.error('miles')}>
        <ChoiceRows
          options={MILES}
          selected={draft.miles}
          wrong={!!errors.error('miles')}
          onPress={(miles) => change({ miles })}
        />
      </Field>
    </QuestionScreen>
  );
}
