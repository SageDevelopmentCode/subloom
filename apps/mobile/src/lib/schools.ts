// Schools that want to be found, and asking to join their bench.
import type { SchoolRating } from '@/lib/on-shift';
import type { SchoolView } from '@/lib/match';
import { TEACHING_STYLES } from '@/lib/school-options';
import type { SubView } from '@/lib/school-view';
import { inLine, labelsOf } from '@/lib/sub-options';
import { DAYS, daysWords, type Day, type Week } from '@/lib/week';

/** What a sub may see about a school it has not met, as `private.school_card` sends it. Never the address or a name. */
export type SchoolCard = Pick<SchoolView, 'name' | 'city' | 'miles' | 'age_min' | 'age_max' | 'kid_count' | 'teaching_styles'> & {
  id: string;
  /** The days it is looking for. Empty once it stopped looking. */
  needs: Day[];
  /** When this sub may ask again. Null means now. */
  ask_again_at: string | null;
  /** From subs who worked there. Null until there are three reviews. */
  rating?: SchoolRating | null;
};

/** A sub that asks to join a bench, as `private.my_requests` sends it. */
export type BenchRequest = {
  id: string;
  /** `expired` is one nobody answered in time. `ended` means something else settled it, such as an invite. */
  status: 'open' | 'accepted' | 'declined' | 'expired' | 'taken_back' | 'ended';
  days: Day[];
  rate: number;
  created_at: string;
  expires_at: string;
  match_id: string | null;
  /** For the school. */
  sub: SubView | null;
  /** For the sub. */
  school: SchoolCard | null;
};

/** Whether subs can find a school, and the days it needs. */
export type Opening = { days: Day[]; is_on: boolean };

/** The database has the same limit in `private.ask_school`. */
export const REQUESTS_MAX = 5;

/** "Austin · about 4 miles away" */
export function placeWords({ city, miles }: Pick<SchoolView, 'city' | 'miles'>): string {
  return [city, miles !== null && `about ${milesWords(miles)} away`].filter(Boolean).join(' · ');
}

export const milesWords = (miles: number) => `${miles} ${miles === 1 ? 'mile' : 'miles'}`;

type About = Pick<SchoolView, 'age_min' | 'age_max' | 'kid_count' | 'teaching_styles'>;

/** "Ages 4 to 11" */
export const agesOf = ({ age_min, age_max }: Pick<About, 'age_min' | 'age_max'>) => (age_min !== null && age_max !== null ? `Ages ${age_min} to ${age_max}` : null);

/** "Ages 4 to 11 · 21 to 40 kids · Projects" */
export function aboutWords({ kid_count, teaching_styles, ...ages }: About): string {
  const styles = labelsOf(TEACHING_STYLES, teaching_styles.filter((one) => one !== 'other'));
  return [
    agesOf(ages),
    kid_count && `${kid_count.replace('-', ' to ').replace('41+', '41 or more')} kids`,
    styles.length > 0 && inLine(styles),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The days a school needs and this sub is free, Monday first. Half a day counts. */
export function sharedDays(needs: readonly Day[], { mornings, afternoons }: Week): Day[] {
  return DAYS.map(({ value }) => value).filter((day) => needs.includes(day) && (mornings.includes(day) || afternoons.includes(day)));
}

/** One circle for each weekday: `both` is a day they need and the sub is free, `needed` one the sub is not. */
export function needSpots(needs: readonly Day[], week: Week): { day: Day; letter: string; how: 'both' | 'needed' | 'none' }[] {
  const shared = sharedDays(needs, week);
  return DAYS.map(({ value, short }) => ({ day: value, letter: short[0], how: shared.includes(value) ? 'both' : needs.includes(value) ? 'needed' : 'none' }));
}

const FORTNIGHT = 14 * 24 * 60 * 60 * 1000;

/** They said lately that their week is right. The database puts those first in `private.search_subs`. */
export const weekIsFresh = ({ week_confirmed_at }: { week_confirmed_at: string }, now: number) => now - Date.parse(week_confirmed_at) < FORTNIGHT;

/** Where a sub stands with a school in the list. */
export type AskState =
  | { kind: 'ask'; days: Day[] }
  /** They are waiting for an answer. */
  | { kind: 'asked'; request: BenchRequest }
  /** The school said no, did not answer, or it ended some other way. */
  | { kind: 'later'; why: 'no' | 'silence' | 'other'; on: string }
  | { kind: 'no_days' };

export function askState(school: SchoolCard, requests: readonly BenchRequest[], week: Week, now: number): AskState {
  // The newest one first.
  const latest = requests.find((one) => one.school?.id === school.id);
  if (latest && isWaiting(latest, now)) return { kind: 'asked', request: latest };
  if (school.ask_again_at && Date.parse(school.ask_again_at) > now) {
    const why = latest?.status === 'declined' ? 'no' : latest?.status === 'expired' || latest?.status === 'open' ? 'silence' : 'other';
    return { kind: 'later', why, on: school.ask_again_at };
  }
  const days = sharedDays(school.needs, week);
  return days.length > 0 ? { kind: 'ask', days } : { kind: 'no_days' };
}

/** Still open, also when the app has been open since before its time ran out. */
export const isWaiting = ({ status, expires_at }: BenchRequest, now: number) => status === 'open' && Date.parse(expires_at) > now;

/** A school that stopped looking is still there while it has a request to answer. */
export function withAsked(found: readonly SchoolCard[], requests: readonly BenchRequest[], now: number): SchoolCard[] {
  const missing = requests.flatMap((one) => (one.school && isWaiting(one, now) && !found.some(({ id }) => id === one.school!.id) ? [one.school] : []));
  return [...missing, ...found];
}

/** "They need Tuesdays and Fridays" */
export function needsWords(needs: readonly Day[]): string {
  return needs.length > 0 ? `They need ${daysWords(needs)}` : 'They are not looking right now';
}
