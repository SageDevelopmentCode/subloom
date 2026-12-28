// Dates and times in plain words, in the time zone of this phone.
import { dayOf, shortDay } from '@/lib/month';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MINUTE = 60 * 1000;

/** "4:00 PM" */
export function clockWords(date: Date): string {
  const hour = date.getHours();
  return `${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** The day of `date`, moved by whole days. Never by hours, because two days a year don't have 24. */
export function dayAfter(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** "Today", "Tomorrow", "Yesterday" or "Wed, Jan 13" */
export function dayWords(date: Date, now: number): string {
  const today = new Date(now);
  const day = dayOf(date);
  if (day === dayOf(today)) return 'Today';
  if (day === dayOf(dayAfter(today, 1))) return 'Tomorrow';
  if (day === dayOf(dayAfter(today, -1))) return 'Yesterday';
  return `${WEEKDAYS[date.getDay()]}, ${shortDay(date)}`;
}

/** "Wed, Jan 13 at 4:00 PM", or "today at 4:00 PM" inside a sentence. */
export function whenWords(iso: string, now: number): string {
  const date = new Date(iso);
  const day = dayWords(date, now);
  return `${day.includes(',') ? day : day.toLowerCase()} at ${clockWords(date)}`;
}

/** "2:14 PM" today, and the day before that. For the end of a row. */
export function agoWords(iso: string, now: number): string {
  const date = new Date(iso);
  const day = dayWords(date, now);
  return day === 'Today' ? clockWords(date) : day === 'Yesterday' ? day : shortDay(date);
}

/** The next days to choose from, today first. */
export function daysAhead(now: number, count: number): { key: string; date: Date; top: string; number: string; month: string; spoken: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const date = dayAfter(new Date(now), i);
    const [month, number] = shortDay(date).split(' ');
    return { key: dayOf(date), date, top: i === 0 ? 'Today' : WEEKDAYS[date.getDay()], number, month, spoken: dayWords(date, now) };
  });
}

/** Long enough for the other side to see it. */
const NOTICE = 30 * MINUTE;

export type Slots = { title: string; times: string[] }[];

/** Every half hour of one day that can still be offered, as ISO times. */
export function slotsOf(day: Date, now: number): Slots {
  const at = (half: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(half / 2), (half % 2) * 30);
  const between = (from: number, to: number) =>
    Array.from({ length: (to - from) * 2 }, (_, i) => at(from * 2 + i))
      .filter((date) => date.getTime() >= now + NOTICE)
      .map((date) => date.toISOString());
  return [
    { title: 'Morning', times: between(7, 12) },
    { title: 'Afternoon', times: between(12, 17) },
    { title: 'Evening', times: between(17, 21) },
  ].filter(({ times }) => times.length > 0);
}

/** Adds the slashes as they type: 01/16/2027. */
export function formatDate(value: string): string {
  let digits = value.replace(/\D/g, '');
  // "3/" can only be March, and "01/7/" the 7th.
  if (/^[2-9]/.test(digits) || /^1\//.test(value)) digits = `0${digits}`;
  if (/^\d{2}[4-9]/.test(digits) || /^\d{2}\/\d\//.test(value)) digits = `${digits.slice(0, 2)}0${digits.slice(2)}`;
  digits = digits.slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** A typed date as the database keeps it, or null when there is no such day. */
export function dateOf(value: string): string | null {
  const [, month, day, year] = /^(\d{2})\/(\d{2})\/(\d{2}|20\d{2})$/.exec(value.trim()) ?? [];
  if (!month) return null;
  const full = year.length === 2 ? `20${year}` : year;
  const date = new Date(Number(full), Number(month) - 1, Number(day));
  // February 30 would turn into March.
  return dayOf(date) === `${full}-${month}-${day}` ? `${full}-${month}-${day}` : null;
}

/** When a background check finished. The database holds the same limits. */
export function checkFinished(value: string, now: number): string | null {
  if (!value.trim()) return 'Enter the date it finished.';
  const date = dateOf(value);
  if (!date) return 'Type the month, day and year, like 01/16/2027.';
  if (date > dayOf(new Date(now))) return 'That date is still to come. Save it once the check is finished.';
  return date < dayOf(dayAfter(new Date(now), -364)) ? 'That is more than a year ago. Run a new check.' : null;
}

/** "2027-01-16" as "Jan 16" */
export function dateWords(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return shortDay(new Date(year, month - 1, day));
}
