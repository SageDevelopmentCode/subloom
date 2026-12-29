import { dayNames, type Match } from '@/lib/match';
import type { News } from '@/lib/moments';
import { isWaiting, type BenchRequest } from '@/lib/schools';
import { firstName } from '@/lib/sub-options';

/**
 * Good news between a school and a sub, for the top of the first tab. A sub sees every invite that still
 * needs an answer, and that they made it onto a bench. A school sees a yes until it has opened it. A no is
 * never news: it waits in Chat.
 */
export function matchNews(matches: readonly Match[], seen: readonly string[] = [], now = Date.now()): News[] {
  return matches.flatMap((match): News[] => {
    const { id, status, school, sub, days, unseen } = match;
    const href = `/chat/${id}` as const;
    if (status === 'invited' && school) {
      return [{ key: `invite:${id}`, kind: 'invite', title: `${school.name} wants you`, line: `To sub on ${dayNames(days)}`, href }];
    }
    // Later there are other things to look at in that chat, and joining is not news twice.
    if (school && unseen && benchIsNew(match, seen, now)) {
      return [{ key: `bench:${id}`, kind: 'yes', title: 'You are on the bench!', line: `${school.name} picked you`, href: `${href}/bench` }];
    }
    if (unseen && yesIsNew(match, seen, now)) {
      // A name of its own. The bee landing must not count as having seen the big moment.
      return [{ key: `yesnews:${id}`, kind: 'yes', title: `${school!.name} said yes!`, line: 'See what comes next', href: `${href}/yes` }];
    }
    // After that there are times and messages, which Chat has the words for.
    if (status === 'talking' && sub && unseen && !match.interview && !match.last) {
      return [{ key: `yes:${id}`, kind: 'yes', title: `${firstName(sub.name)} said yes`, line: 'See what comes next', href }];
    }
    return [];
  });
}

/** More than this and the rest of the page would be a long way down. */
const MOST = 3;

/** For a school: subs that asked to join and wait for an answer. */
export function requestNews(requests: readonly BenchRequest[], now = Date.now()): News[] {
  const waiting = requests.filter((one) => one.sub && isWaiting(one, now));
  if (waiting.length > MOST) {
    return [{ key: `requests:${waiting[0].id}`, kind: 'request', title: `${waiting.length} subs want to join`, line: 'See who they are', href: '/bench/progress' }];
  }
  return waiting.map(({ id, sub, days }) => ({
    key: `request:${id}`,
    kind: 'request',
    title: `${firstName(sub!.name)} wants to join`,
    line: `For ${dayNames(days)}`,
    href: `/find/sub/${sub!.id}`,
  }));
}

/** What the last step to the bench earned. Only one of them plays. */
export type BenchMoment = 'first' | 'every_day' | 'one_more';

/**
 * For the school: `bench` is everyone on it now, with the new one. For the sub: how many benches they are
 * on. `seen` keeps the two biggest from playing twice on this phone.
 */
export function benchMoment(count: number, everyDay: boolean, seen: readonly string[]): BenchMoment {
  if (count === 1 && !seen.includes(BENCH_KEYS.first)) return 'first';
  return everyDay && !seen.includes(BENCH_KEYS.every_day) ? 'every_day' : 'one_more';
}
export const BENCH_KEYS = { first: 'first-bench', every_day: 'every-day-covered' } as const;

/** The day someone joins, remembered by phone. */
export const benchKey = (matchId: string) => `onbench:${matchId}`;

/** The day a school says yes to a sub that asked, remembered by phone. */
export const yesKey = (matchId: string) => `saidyes:${matchId}`;

const FORTNIGHT = 14 * 24 * 60 * 60 * 1000;

/** Someone joined, and this phone has not shown it yet. On a new phone, old ones are not news. */
export function benchIsNew({ id, status, benched_at }: Match, seen: readonly string[], now: number): boolean {
  return status === 'bench' && !!benched_at && now - Date.parse(benched_at) < FORTNIGHT && !seen.includes(benchKey(id));
}

/** For the sub: a school said yes to them, and this phone has not shown it yet. */
export function yesIsNew({ id, status, asked, school, answered_at }: Match, seen: readonly string[], now: number): boolean {
  return !!asked && !!school && status === 'talking' && !!answered_at && now - Date.parse(answered_at) < FORTNIGHT && !seen.includes(yesKey(id));
}
