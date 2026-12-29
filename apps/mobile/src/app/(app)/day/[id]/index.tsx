import { useLocalSearchParams } from 'expo-router';

import { DayGate } from '@/components/day/day-gate';
import { SchoolDayPage } from '@/components/day/school-day';
import { SubDayPage } from '@/components/day/sub-day';
import { useDays } from '@/lib/days';
import { useSession } from '@/lib/session';

/** One day, from either side. */
export default function OneDay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account } = useSession();
  const { schoolDays, subDays } = useDays();
  if (account?.profile.role === 'school') return <DayGate list={schoolDays} id={id}>{(day) => <SchoolDayPage key={day.id} day={day} />}</DayGate>;
  return <DayGate list={subDays} id={id}>{(day) => <SubDayPage key={day.id} day={day} />}</DayGate>;
}
