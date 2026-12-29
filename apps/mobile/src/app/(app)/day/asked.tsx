import { Redirect, useLocalSearchParams } from 'expo-router';

import { useDays } from '@/lib/days';

/** Right after asking, only the teacher and the day are known here. This finds the day they became. */
export default function Asked() {
  const { teacher, day } = useLocalSearchParams<{ teacher: string; day: string }>();
  const { schoolDays } = useDays();
  const made = schoolDays?.find((one) => one.teacher.id === teacher && one.day === day && one.status !== 'cancelled' && one.status !== 'handled');
  return <Redirect href={made ? { pathname: '/day/[id]', params: { id: made.id } } : '/days'} />;
}
