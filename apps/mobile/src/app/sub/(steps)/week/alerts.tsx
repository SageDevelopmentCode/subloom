import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { useQuestion } from '@/lib/use-question';

const CHOICES = [
  { value: 'yes', label: 'Yes, from 5:30 a.m.', icon: 'bell' },
  { value: 'no', label: 'No, let me sleep', icon: 'moon' },
] as const;

type Choice = (typeof CHOICES)[number]['value'];

export default function AlertsQuestion() {
  const { account, saving, problem, answer } = useQuestion('alerts', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const saved = account?.sub?.early_alerts;
  const [draft, change] = useDraft('alerts', {
    early: (typeof saved === 'boolean' ? (saved ? 'yes' : 'no') : null) as Choice | null,
  });
  const errors = useErrors({ early: draft.early ? null : 'Pick yes or no.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { early_alerts: draft.early === 'yes' }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="Want early alerts?"
      lead="Same-day jobs come up early and go fast."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="early" error={errors.error('early')}>
        <ChoiceRows
          options={CHOICES}
          selected={draft.early}
          wrong={!!errors.error('early')}
          onPress={(early) => change({ early })}
        />
      </Field>
      <Note icon="bell">Alerts are not running yet. We save your choice for when they start.</Note>
    </QuestionScreen>
  );
}
