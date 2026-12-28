import { isYourTurn, lastMoved, type Match } from '@/lib/match';
import { dayStates, type SubView } from '@/lib/school-view';
import { stepsDone } from '@/lib/steps';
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

/** Everyone between an invite and the bench: whoever needs the school first, then whoever is closest. */
export function onTheirWay(matches: readonly Match[], now: number): Match[] {
  const far = (match: Match) => (match.status === 'talking' ? stepsDone(match) : 0);
  return matches
    .filter(({ status }) => status === 'talking' || status === 'invited')
    .sort(
      (a, b) =>
        Number(isYourTurn(b, now)) - Number(isYourTurn(a, now)) || far(b) - far(a) || Date.parse(lastMoved(b)) - Date.parse(lastMoved(a))
    );
}

/** Where the bench stands, in one line and a little more. */
export function benchWords(bench: readonly SubView[], started: boolean): { title: string; line: string | null } {
  if (bench.length === 0) {
    return { title: 'No subs on your bench yet', line: started ? null : 'Find someone you trust now, so a sick day is one tap.' };
  }
  return {
    title: bench.length === 1 ? '1 sub on your bench' : `${bench.length} subs on your bench`,
    line: biggestGap(bench)?.line ?? 'At least two people are free every day.',
  };
}

/** The one button under it all. It steps back when someone is already on the way or nothing is missing. */
export function findButton(bench: readonly SubView[], started: boolean): { label: string; day?: Day; quiet: boolean } {
  if (bench.length === 0) return started ? { label: 'Find more subs', quiet: true } : { label: 'Find your first sub', quiet: false };
  const gap = biggestGap(bench);
  return gap ? { label: gap.label, day: gap.day, quiet: false } : { label: 'Find more subs', quiet: true };
}

/** "Good morning, Kim" */
export function greeting(name: string, hour: number): string {
  const time = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${time}, ${name}` : time;
}
