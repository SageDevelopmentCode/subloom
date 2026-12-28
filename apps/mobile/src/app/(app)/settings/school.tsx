import { useRef } from 'react';

import { AgeRange } from '@/components/ui/age-range';
import { ChoiceRows, ChoiceTiles } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import type { ScreenHandle } from '@/components/ui/screen';
import { saveSchoolDetails } from '@/lib/bench-api';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { KID_COUNTS, TEACHING_STYLES, type KidCount, type TeachingStyle } from '@/lib/school-options';
import { useSession } from '@/lib/session';
import { toggle } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

/** What subs read about the school before they say yes. It changes over the years, unlike the name and the address. */
export default function SchoolDetails() {
  const { school } = useSession().account ?? {};
  const screen = useRef<ScreenHandle>(null);
  const { values, change, save, ...edit } = useEdit({
    kids: (school?.kid_count ?? null) as KidCount | null,
    ages: { min: school?.age_min ?? 4, max: school?.age_max ?? 11 },
    styles: (school?.teaching_styles ?? []) as TeachingStyle[],
  });
  const errors = useErrors({
    kids: values.kids ? null : 'Pick how many kids you have.',
    styles: values.styles.length > 0 ? null : 'Pick at least one.',
  });

  async function done() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    await save(['details'], () =>
      saveSchoolDetails({ kid_count: values.kids!, age_min: values.ages.min, age_max: values.ages.max, teaching_styles: values.styles })
    );
  }

  return (
    <EditScreen ref={screen} title="Kids and teaching" lead="Subs read this before they say yes." problem={edit.problem} saving={edit.saving} done={edit.done} onSave={done}>
      <Field name="kids" label="How many kids do you have?" error={errors.error('kids')}>
        <ChoiceRows options={KID_COUNTS} selected={values.kids} wrong={!!errors.error('kids')} onPress={(kids) => change({ kids })} />
      </Field>
      <Field name="ages" label="How old are they?">
        <AgeRange value={values.ages} onChange={(ages) => change({ ages })} />
      </Field>
      <Field name="styles" label="How do you teach?" error={errors.error('styles')}>
        <ChoiceTiles multiple options={TEACHING_STYLES} selected={values.styles} wrong={!!errors.error('styles')} onPress={(style) => change({ styles: toggle(values.styles, style) })} />
      </Field>
    </EditScreen>
  );
}
