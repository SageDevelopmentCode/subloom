import { isYourTurn, lastMoved, profileOf, type Match } from '@/lib/match';
import { dayOf, shortDay } from '@/lib/month';
import { dayStates, type SubView } from '@/lib/school-view';
import { stepsDone } from '@/lib/steps';
import { DAYS, type Day } from '@/lib/week';
import { dayAfter } from '@/lib/when';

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
};

/** What to fill in when a school lets subs find it: the days nobody covers, or else those with one sub. */
export function daysToFill(bench: readonly SubView[]): Day[] {
  const counts = freeCounts(bench);
  const fewest = Math.min(...counts.map(({ count }) => count));
  return counts.filter(({ count }) => count === Math.min(fewest, 1)).map(({ day }) => day);
}

/** The one day most worth finding someone for. Null when two people are free every day. */
export function biggestGap(bench: readonly SubView[]): Gap | null {
  const counts = freeCounts(bench);
  const fewest = Math.min(...counts.map(({ count }) => count));
  if (fewest > 1) return null;
  const { day } = counts.find(({ count }) => count === fewest)!;
  return { day, label: `Find a ${DAYS.find(({ value }) => value === day)!.name} sub` };
}

/** Everyone on the bench. Whoever joined first comes first, so each keeps their own pot and flower when more join. */
export const onBench = (matches: readonly Match[]): Match[] =>
  matches
    .filter(({ status }) => status === 'bench')
    .sort((a, b) => (a.benched_at ?? '').localeCompare(b.benched_at ?? '') || a.id.localeCompare(b.id));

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

/** Where the bench stands: how many are on it, and how many of those can be asked. Only a school that is new here gets a little more. */
export function benchWords(count: number, ready: number, started: boolean): { title: string; line: string | null } {
  if (count === 0) {
    return { title: 'No subs on your bench yet', line: started ? null : 'Find someone you trust now, so a sick day is one tap.' };
  }
  const line = ready === count ? null : ready === 0 ? 'Nobody can be asked right now' : `${ready} can be asked right now`;
  return { title: count === 1 ? '1 sub on your bench' : `${count} subs on your bench`, line };
}

/** The one button under the week. It steps back when someone is already on the way or nothing is missing. */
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

// How someone on the bench is doing ---------------------------------------------------------------

/**
 * `due` still counts, but the check needs a new one soon. Someone who is paused or whose check ran out stays
 * on the bench and is not asked. The school pauses someone for itself. `away` is a break the sub takes from
 * every school. `unavailable` is a pause by our team, and nobody hears why.
 */
export type Standing = 'ready' | 'due' | 'ran_out' | 'paused' | 'away' | 'unavailable';

/** The school hears about it this many days before. */
const WARN = 30;

/** The first day a check no longer counts, a year after it. The database has the same rule in `private.check_is_good`. */
export function checkEnds(finishedOn: string): string {
  const [year, ...rest] = finishedOn.split('-');
  const day = rest.join('-');
  return `${Number(year) + 1}-${day === '02-29' ? '02-28' : day}`;
}

/** Whether the check of someone on the bench still counts. */
export function checkState({ check }: Pick<Match, 'check'>, today: string): 'good' | 'due' | 'ran_out' {
  if (!check?.finished_on) return 'ran_out';
  const ends = checkEnds(check.finished_on);
  if (today >= ends) return 'ran_out';
  const [year, month, day] = today.split('-').map(Number);
  return dayOf(dayAfter(new Date(year, month - 1, day), WARN)) >= ends ? 'due' : 'good';
}

export function standing(match: Pick<Match, 'check' | 'bench' | 'sub' | 'unavailable'>, today: string): Standing {
  if (match.unavailable) return 'unavailable';
  if (match.bench?.paused_at) return 'paused';
  if (match.sub && 'paused' in match.sub && match.sub.paused) return 'away';
  const check = checkState(match, today);
  return check === 'good' ? 'ready' : check;
}

export const isReady = (how: Standing) => how === 'ready' || how === 'due';

/** Everyone who can be asked today. Only they cover a day. */
export const readyBench = (matches: readonly Match[], today: string): SubView[] =>
  onBench(matches).flatMap((match) => (isReady(standing(match, today)) ? (profileOf(match) ?? []) : []));

/** Whose check needs a new one, the most urgent first. Someone who is paused can wait. */
export const renewals = (matches: readonly Match[], today: string): Match[] =>
  onBench(matches)
    .filter((match) => ['due', 'ran_out'].includes(standing(match, today)))
    .sort((a, b) => (a.check?.finished_on ?? '').localeCompare(b.check?.finished_on ?? ''));

/** Half a year. Closer than that, nobody wonders which year it is. */
const FAR = 182 * 24 * 60 * 60 * 1000;

/** The last day a check counts: "Jan 16", with the year only when it is far from today. */
export function renewBy(finishedOn: string, today: string): string {
  const [year, month, day] = checkEnds(finishedOn).split('-').map(Number);
  const last = dayAfter(new Date(year, month - 1, day), -1);
  const far = Math.abs(last.getTime() - new Date(`${today}T00:00`).getTime()) > FAR;
  return `${shortDay(last)}${far ? `, ${last.getFullYear()}` : ''}`;
}

// Who to ask first --------------------------------------------------------------------------------

/** Everyone who is free that day, first to ask first. Someone the school has not put in order comes after the rest, in the order they joined. */
export function callOrder(matches: readonly Match[], day: Day): Match[] {
  const at = (match: Match) => match.bench?.order[day] ?? Number.MAX_SAFE_INTEGER;
  return onBench(matches)
    .filter((match) => {
      const sub = profileOf(match);
      return !!sub && (sub.mornings.includes(day) || sub.afternoons.includes(day));
    })
    .sort((a, b) => at(a) - at(b));
}

/** The same list with one of them in another place. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [one] = next.splice(from, 1);
  next.splice(to, 0, one);
  return next;
}

export type Orders = Record<Day, string[]>;

export const ordersOf = (matches: readonly Match[]): Orders =>
  Object.fromEntries(DAYS.map(({ value }) => [value, callOrder(matches, value).map(({ id }) => id)])) as Orders;

/** Only the days they changed, so another phone's work on the other days stays. */
export function changedOrders(saved: Orders, now: Orders): Partial<Orders> {
  return Object.fromEntries(DAYS.flatMap(({ value }) => (saved[value].join() === now[value].join() ? [] : [[value, now[value]]])));
}
