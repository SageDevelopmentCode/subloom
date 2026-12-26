import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

const ROLES = [
  { value: 'owner', label: 'Owner', icon: 'school' },
  { value: 'director', label: 'Director', icon: 'person' },
  { value: 'lead_teacher', label: 'Lead teacher', icon: 'book' },
] as const;

type Role = (typeof ROLES)[number]['value'];

export default function RoleQuestion() {
  const { account, saving, problem, answer } = useQuestion('role');
  const screen = useRef<ScreenHandle>(null);
  const [draft, change] = useDraft('role', { role: (account?.school?.owner_role ?? null) as Role | null });
  const errors = useErrors({ role: draft.role ? null : 'Pick what you do at the school.' });

  async function next() {
    const wrong = errors.submit();
    if (wrong) return screen.current?.reveal(wrong.name, wrong.message);
    await answer((current) => saveSchool(current, { owner_role: draft.role }));
  }

  return (
    <QuestionScreen ref={screen} title="What do you do there?" problem={problem} busy={saving} onContinue={next}>
      <Field name="role" error={errors.error('role')}>
        <ChoiceRows
          options={ROLES}
          selected={draft.role}
          wrong={!!errors.error('role')}
          onPress={(role) => change({ role })}
        />
      </Field>
    </QuestionScreen>
  );
}
