import { useRef } from 'react';

import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { WeekGrid } from '@/components/ui/week-grid';
import { useErrors } from '@/lib/form';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { useQuestion } from '@/lib/use-question';
import { weekWords, type Day, type Week } from '@/lib/week';

export default function FreeQuestion() {
  const { account, saving, problem, answer } = useQuestion('free', 'sub');
  const screen = useRef<ScreenHandle>(null);
  const [week, change] = useDraft<Week>('free', {
    mornings: (account?.sub?.free_mornings ?? []) as Day[],
    afternoons: (account?.sub?.free_afternoons ?? []) as Day[],
  });
  const words = weekWords(week);
  const errors = useErrors({ free: words ? null : 'Tap at least one morning or afternoon.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSub(current, { free_mornings: week.mornings, free_afternoons: week.afternoons }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="When are you usually free?"
      lead="Tap a whole day, or just half of it."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="free" error={errors.error('free')}>
        <WeekGrid week={week} onChange={change} wrong={!!errors.error('free')} />
      </Field>
      <Note icon="calendar">{words ?? 'You choose every job, so this is only a start.'}</Note>
    </QuestionScreen>
  );
}
