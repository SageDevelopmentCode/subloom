import { router } from 'expo-router';
import { useRef } from 'react';

import { ChoiceRows } from '@/components/ui/choices';
import { Field } from '@/components/ui/field';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { useInviteDraft } from '@/lib/invite-draft';
import { dayStates } from '@/lib/school-view';
import { toggle } from '@/lib/sub-options';
import { DAYS } from '@/lib/week';

/** Only the days the sub is free. Whatever the school was searching for is already on. */
export default function InviteDays() {
  const { sub, name, free, days, setDays } = useInviteDraft();
  const screen = useRef<ScreenHandle>(null);
  const { error, submit } = useErrors({ days: days.length === 0 ? 'Pick at least one day.' : null });
  const half = dayStates(sub).flatMap(({ day, free: much }) => (much === 'half' ? [day] : []));
  const options = DAYS.filter(({ value }) => free.includes(value)).map(({ value, name: day }) => ({
    value,
    label: half.includes(value) ? `${day} ${sub.mornings.includes(value) ? 'morning' : 'afternoon'}` : day,
  }));

  function next() {
    const wrong = submit();
    if (!wrong) return router.push('/find/invite/reason');
    haptics.error();
    screen.current?.reveal(wrong.name, wrong.message);
  }

  return (
    <QuestionScreen ref={screen} title={`Which days do you need ${name}?`} lead={`These are the days ${name} is free. Pick any that help.`} onContinue={next}>
      <Field name="days" error={error('days')}>
        <ChoiceRows options={options} selected={days} onPress={(day) => setDays(toggle(days, day))} wrong={!!error('days')} />
      </Field>
    </QuestionScreen>
  );
}
