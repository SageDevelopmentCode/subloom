import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { AGE_GROUPS, toggle, type AgeGroup } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

export default function EditAges() {
  const { sub } = useSession().account ?? {};
  const screen = useRef<ScreenHandle>(null);
  const { values, change, save, ...edit } = useEdit({ ages: (sub?.age_groups ?? []) as AgeGroup[] });
  const errors = useErrors({ ages: values.ages.length > 0 ? null : 'Pick at least one age.' });

  async function done() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await save(['ages'], (current) => saveSub(current, { age_groups: values.ages }));
  }

  return (
    <EditScreen
      ref={screen}
      title="Which ages do you enjoy?"
      lead="Pick all that fit."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={done}>
      <Field name="ages" error={errors.error('ages')}>
        <ChoiceRows
          options={AGE_GROUPS}
          selected={values.ages}
          wrong={!!errors.error('ages')}
          onPress={(value) => change({ ages: toggle(values.ages, value) })}
        />
      </Field>
    </EditScreen>
  );
}
