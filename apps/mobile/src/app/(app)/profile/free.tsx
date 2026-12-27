import { useRef } from 'react';

import { Field } from '@/components/ui/field';
import { EditScreen } from '@/components/ui/edit-screen';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { WeekGrid } from '@/components/ui/week-grid';
import { useErrors } from '@/lib/form';
import { saveSub } from '@/lib/sub-api';
import { useSession } from '@/lib/session';
import { useEdit } from '@/lib/use-edit';
import { weekWords, type Week } from '@/lib/week';

export default function EditFree() {
  const { sub } = useSession().account ?? {};
  const screen = useRef<ScreenHandle>(null);
  const { values, change, save, ...edit } = useEdit({
    mornings: sub?.free_mornings ?? [],
    afternoons: sub?.free_afternoons ?? [],
  } as Week);
  const words = weekWords(values);
  const errors = useErrors({ week: words ? null : 'Pick at least one time you are free.' });

  async function done() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await save(['free'], (current) => saveSub(current, { free_mornings: values.mornings, free_afternoons: values.afternoons }));
  }

  return (
    <EditScreen
      ref={screen}
      title="When are you usually free?"
      lead="Tap a whole day, or just half of it."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={done}>
      <Field name="week" error={errors.error('week')}>
        <WeekGrid week={values} onChange={change} wrong={!!errors.error('week')} />
      </Field>
      {words && (
        <Text type="strong" style={{ textAlign: 'center' }}>
          {words}
        </Text>
      )}
    </EditScreen>
  );
}
