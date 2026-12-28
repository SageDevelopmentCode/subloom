import type { Ages } from '@/lib/ages';
import { inLine } from '@/lib/sub-options';
import { and, DAYS, type Day } from '@/lib/week';

/** What a school can ask for. Only what our team has checked counts as having it. */
export const MUSTS = [
  { value: 'certificate', label: 'Certificate' },
  { value: 'cpr', label: 'CPR' },
  { value: 'first_aid', label: 'First aid' },
  { value: 'special_needs', label: 'Special needs' },
] as const;
export type Must = (typeof MUSTS)[number]['value'];

export const WITHIN = [
  { value: '5', label: '5 miles' },
  { value: '10', label: '10 miles' },
  { value: '20', label: '20 miles' },
] as const;
export const FARTHEST = 20;

export type Filters = {
  /** Free on any of these. None means any day. */
  days: readonly Day[];
  /** Null means any age. */
  ages: Ages | null;
  must: readonly Must[];
  within: number;
  /** Most they want to pay for an hour. Null means any rate. */
  topRate: number | null;
};

/** What a school starts with: the ages it teaches, and not too far away. */
export function startFilters(school: { age_min: number | null; age_max: number | null } | null | undefined): Filters {
  const { age_min: min, age_max: max } = school ?? {};
  return { days: [], ages: min != null && max != null ? { min, max } : null, must: [], within: 10, topRate: null };
}

/** The filters in one line: "10 miles · ages 4 to 11 · up to $30". The days have their own chips. */
export function filterWords({ ages, must, within, topRate }: Filters): string {
  return [
    `${within} miles`,
    ages && (ages.min === ages.max ? `age ${ages.min}` : `ages ${ages.min} to ${ages.max}`),
    topRate !== null && `up to $${topRate}`,
    must.length > 0 && inLine(MUSTS.filter(({ value }) => must.includes(value)).map(({ label }) => label)),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** For the database function. */
export function searchArgs({ days, ages, must, within, topRate }: Filters) {
  return {
    days: [...days],
    must: [...must],
    within,
    ...(ages && { age_from: ages.min, age_to: ages.max }),
    ...(topRate !== null && { top_rate: topRate }),
  };
}

export type Looser = {
  /** What to ask for less of, as the words on a button. */
  label: string;
  filters: Filters;
};

/** Ways to ask for less when nobody was found, the smallest change first. The screen offers one that works. */
export function looser(filters: Filters): Looser[] {
  const { days, must, within, topRate, ages } = filters;
  const ways: Looser[] = [];
  if (within < FARTHEST) ways.push({ label: `Look within ${FARTHEST} miles`, filters: { ...filters, within: FARTHEST } });
  if (topRate !== null) ways.push({ label: 'Look at any rate', filters: { ...filters, topRate: null } });
  if (must.length > 0) ways.push({ label: 'Look without must-haves', filters: { ...filters, must: [] } });
  if (days.length > 0) ways.push({ label: 'Look on any day', filters: { ...filters, days: [] } });
  if (ages) ways.push({ label: 'Look for any age', filters: { ...filters, ages: null } });
  if (ways.length > 1) {
    ways.push({ label: 'Show everyone near you', filters: { days: [], ages: null, must: [], within: FARTHEST, topRate: null } });
  }
  return ways;
}

/** "7 subs", "1 sub" */
export function subsWords(count: number): string {
  return `${count} ${count === 1 ? 'sub' : 'subs'}`;
}

/** Above the results: "3 subs free Mon or Thu". */
export function foundWords(total: number, days: readonly Day[]): string {
  const names = DAYS.filter(({ value }) => days.includes(value)).map(({ short }) => short);
  return `${subsWords(total)} ${names.length > 0 ? `free ${and(names)!.replace(' and ', ' or ')}` : 'near you'}`;
}
