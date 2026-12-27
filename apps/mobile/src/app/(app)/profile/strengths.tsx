import { useRef } from 'react';

import { ChoiceTiles } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import { Note } from '@/components/ui/notice';
import type { ScreenHandle } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { checkPublicWords } from '@/lib/contact';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { GREAT_AT, HELLO_MAX, type GreatAt } from '@/lib/profile-options';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { toggle } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

export default function EditStrengths() {
  const { sub } = useSession().account ?? {};
  const screen = useRef<ScreenHandle>(null);
  const { values, change, save, ...edit } = useEdit({
    greatAt: (sub?.great_at ?? []) as GreatAt[],
    hello: sub?.hello ?? '',
  });
  const errors = useErrors({
    greatAt: values.greatAt.length > 0 ? null : 'Pick at least one.',
    hello: checkPublicWords(values.hello, 'Write a short hello.'),
  });

  async function done() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    await save(['strengths'], (current) => saveSub(current, { great_at: values.greatAt, hello: values.hello.trim() }));
  }

  return (
    <EditScreen
      ref={screen}
      title="What are you great at?"
      lead="Pick all that fit."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={done}>
      <Field name="greatAt" error={errors.error('greatAt')}>
        <ChoiceTiles
          multiple
          options={GREAT_AT}
          selected={values.greatAt}
          wrong={!!errors.error('greatAt')}
          onPress={(value) => change({ greatAt: toggle(values.greatAt, value) })}
        />
      </Field>
      <TextField
        name="hello"
        label="Say hello"
        aside={`${values.hello.length} of ${HELLO_MAX}`}
        placeholder="I love read-alouds, and I stay calm when feelings get big."
        value={values.hello}
        // One short paragraph. A line break would only make the card taller.
        onChangeText={(hello) => change({ hello: hello.replace(/\n+/g, ' ') })}
        onBlur={() => errors.leave('hello', values.hello)}
        error={errors.error('hello')}
        multiline
        maxLength={HELLO_MAX}
        autoCapitalize="sentences"
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
      />
      <Note icon="eye">Schools read this first, so leave out your last name and how to reach you.</Note>
    </EditScreen>
  );
}
