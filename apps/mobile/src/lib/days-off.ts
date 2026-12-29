// The days that differ from a sub's usual week.
import { dayOf, shortDay } from '@/lib/month';
import { and, DAYS, type Day, type Week } from '@/lib/week';
import { dayAfter } from '@/lib/when';

/** Six weeks, as far as anyone plans a day off. The database takes 60 days. */
const WEEKS = 6;

/** More than this is a list, not a sentence. */
const MOST = 3;

const dateOf = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
};

export type CalendarDay = { day: string; date: Date; weekday: Day; past: boolean };

/** This week and the ones after it, Monday to Friday. On a weekend it starts with the next one. */
export function calendarWeeks(now: number): CalendarDay[][] {
  const today = new Date(now);
  const isodow = today.getDay() || 7;
  const monday = dayAfter(today, isodow > 5 ? 8 - isodow : 1 - isodow);
  return Array.from({ length: WEEKS }, (_, week) =>
    DAYS.map(({ value }, i) => {
      const date = dayAfter(monday, week * 7 + i);
      const day = dayOf(date);
      return { day, date, weekday: value, past: day < dayOf(today) };
    })
  );
}

export type DayChange = { day: string; free: boolean };

/** Whether they are free on a day: what they said about that day, or else their usual week. */
export function isFree({ day, weekday }: Pick<CalendarDay, 'day' | 'weekday'>, week: Week, changes: readonly DayChange[]): boolean {
  return changes.find((one) => one.day === day)?.free ?? (week.mornings.includes(weekday) || week.afternoons.includes(weekday));
}

/** The coming days they are usually free and now are not. */
export function daysOff(week: Week, changes: readonly DayChange[], today: string): string[] {
  return changes
    .filter(({ day, free }) => {
      const weekday = DAYS[dateOf(day).getDay() - 1]?.value;
      return !free && day >= today && !!weekday && (week.mornings.includes(weekday) || week.afternoons.includes(weekday));
    })
    .map(({ day }) => day)
    .sort();
}

/** "Off Jan 4 and 5" or "Off Jan 4, 5 and Feb 1". Null when there are none. */
export function daysOffWords(days: readonly string[], today: string): string | null {
  const coming = days.filter((day) => day >= today).sort();
  if (coming.length === 0) return null;
  const words = coming.slice(0, MOST).map((day, i, all) => {
    const words = shortDay(dateOf(day));
    // The month once, until it changes.
    return i > 0 && all[i - 1].slice(0, 7) === day.slice(0, 7) ? words.split(' ')[1] : words;
  });
  const more = coming.length - words.length;
  return `Off ${and(more > 0 ? [...words, `${more} more ${more === 1 ? 'day' : 'days'}`] : words)}`;
}
