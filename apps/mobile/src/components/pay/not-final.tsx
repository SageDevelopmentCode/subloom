import { router } from 'expo-router';

import { IconBadge, PayRow, Rows, Section } from '@/components/pay/parts';
import { notFinalLine, type DayPay, type Pay } from '@/lib/pay';
import { dateWords } from '@/lib/shifts';

/** Worked, but not owed yet: the hours are still open. It says what is missing, and is never in the total. */
export function NotFinalDays({ pay, school }: { pay: Pay; school: boolean }) {
  const checking = pay.days.filter((day) => day.checking);
  if (pay.waiting.length + checking.length === 0) return null;
  return (
    <Section title="Not final yet">
      <Rows>
        {pay.waiting.map((day) => {
          const line = notFinalLine(day, school);
          const act = line === 'Check the hours' || line === 'Add your hours';
          return (
            <PayRow
              key={day.id}
              mark={<IconBadge icon="clock" tint={2} />}
              title={`${day.name}, ${dateWords(day.day)}`}
              line={line}
              needs={act}
              hint="Opens the day"
              onPress={day.can_open ? () => router.push(act && line === 'Check the hours' ? { pathname: '/day/[id]/hours', params: { id: day.id } } : { pathname: '/day/[id]', params: { id: day.id } }) : undefined}
            />
          );
        })}
        {checking.map((day: DayPay) => (
          <PayRow key={day.id} mark={<IconBadge icon="clock" tint={2} />} title={`${day.name}, ${dateWords(day.day)}`} line="The hours are looked at again" hint="Opens this day" onPress={() => router.push({ pathname: '/pay/day/[id]', params: { id: day.id } })} />
        ))}
      </Rows>
    </Section>
  );
}
