import { dayStates, type SubView } from '@/lib/school-view';
import { and, DAYS, type Day } from '@/lib/week';

export type DayCount = { day: Day; short: string; count: number };

/** How many subs on the bench are free on each weekday. Half a day counts. */
export function freeCounts(bench: readonly SubView[]): DayCount[] {
  return DAYS.map(({ value, short }, i) => ({
    day: value,
    short,
    count: bench.filter((sub) => dayStates(sub)[i].free !== 'none').length,
  }));
}

export type Gap = {
  day: Day;
  /** "Find a Thursday sub" */
  label: string;
  line: string;
};

/** The one day most worth finding someone for. Null when two people are free every day. */
export function biggestGap(bench: readonly SubView[]): Gap | null {
  const counts = freeCounts(bench);
  const fewest = Math.min(...counts.map(({ count }) => count));
  if (fewest > 1) return null;
  const thin = counts.filter(({ count }) => count === fewest);
  const { name, value } = DAYS.find((day) => day.value === thin[0].day)!;
  const days = thin.length === DAYS.length ? 'any day' : and(thin.map(({ day }) => `${DAYS.find((one) => one.value === day)!.name}s`), 'or')!;
  return { day: value, label: `Find a ${name} sub`, line: fewest === 0 ? `No one is free on ${days} yet.` : `Only one person is free on ${days}.` };
}

/** "Good morning, Kim" */
export function greeting(name: string, hour: number): string {
  const time = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${time}, ${name}` : time;
}
