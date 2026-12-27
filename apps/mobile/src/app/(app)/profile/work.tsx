import { useRef } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { EXPERIENCE, toggle, type Experience } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

export default function EditWork() {
  const { sub } = useSession().account ?? {};
  const screen = useRef<ScreenHandle>(null);
  const { values, change, save, ...edit } = useEdit({ experience: (sub?.experience ?? []) as Experience[] });
  const errors = useErrors({ experience: values.experience.length > 0 ? null : 'Pick at least one. Other is fine too.' });

  async function done() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await save(['work'], (current) => saveSub(current, { experience: values.experience }));
  }

  return (
    <EditScreen
      ref={screen}
      title="Your work with kids"
      lead="Pick all that fit."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={done}>
      <Field name="experience" error={errors.error('experience')}>
        <ChoiceTiles
          multiple
          minHeight={112}
          options={EXPERIENCE}
          selected={values.experience}
          wrong={!!errors.error('experience')}
          onPress={(value) => change({ experience: toggle(values.experience, value) })}
        />
      </Field>
    </EditScreen>
  );
}
