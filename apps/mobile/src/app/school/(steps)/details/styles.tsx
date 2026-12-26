import { useRef } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

const STYLES = [
  { value: 'projects', label: 'Projects', icon: 'pencil' },
  { value: 'montessori', label: 'Montessori', icon: 'blocks' },
  { value: 'classical', label: 'Classical', icon: 'columns' },
  { value: 'faith', label: 'Faith', icon: 'heart' },
  { value: 'nature', label: 'Nature', icon: 'leaf' },
  { value: 'other', label: 'Other', icon: 'dots' },
] as const;

type Style = (typeof STYLES)[number]['value'];

export default function StylesQuestion() {
  const { account, saving, problem, answer } = useQuestion('styles');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('styles', { styles: (account?.school?.teaching_styles ?? []) as Style[] });
  const errors = useErrors({ styles: draft.styles.length > 0 ? null : 'Pick at least one.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { teaching_styles: draft.styles }));
  }

  return (
    <QuestionScreen
      ref={screen}
      title="How do you teach?"
      lead="Pick all that fit."
      problem={problem}
      busy={saving}
      onContinue={next}>
      <Field name="styles" error={errors.error('styles')}>
        <ChoiceTiles
          multiple
          minHeight={112}
          options={STYLES}
          selected={draft.styles}
          wrong={!!errors.error('styles')}
          onPress={(style) =>
            change({
              styles: draft.styles.includes(style)
                ? draft.styles.filter((other) => other !== style)
                : [...draft.styles, style],
            })
          }
        />
      </Field>
    </QuestionScreen>
  );
}
