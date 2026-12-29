export const DAYS = [
  { value: 'mon', short: 'Mon', name: 'Monday' },
  { value: 'tue', short: 'Tue', name: 'Tuesday' },
  { value: 'wed', short: 'Wed', name: 'Wednesday' },
  { value: 'thu', short: 'Thu', name: 'Thursday' },
  { value: 'fri', short: 'Fri', name: 'Friday' },
] as const;

export type Day = (typeof DAYS)[number]['value'];
export type Half = 'mornings' | 'afternoons';
export type Week = Record<Half, Day[]>;

/** Turns one morning or afternoon on or off. */
export function toggleHalf(week: Week, half: Half, day: Day): Week {
  const on = week[half].includes(day);
  return { ...week, [half]: inOrder(on ? week[half].filter((other) => other !== day) : [...week[half], day]) };
}

/** Fills the whole day, or clears it when it is already full. */
export function toggleDay(week: Week, day: Day): Week {
  const full = week.mornings.includes(day) && week.afternoons.includes(day);
  const change = (days: Day[]) => inOrder(full ? days.filter((other) => other !== day) : [...new Set([...days, day])]);
  return { mornings: change(week.mornings), afternoons: change(week.afternoons) };
}

/** Always Monday first, however they were tapped. */
const inOrder = (days: Day[]) => DAYS.map(({ value }) => value).filter((day) => days.includes(day));

/** "Tuesdays and Fridays", or "every weekday". Follows "They need". */
export function daysWords(days: readonly Day[]): string {
  if (days.length === DAYS.length) return 'every weekday';
  return and(DAYS.filter(({ value }) => days.includes(value)).map(({ name }) => `${name}s`)) ?? '';
}

/** The week in one sentence: "Free Mon and Thu, plus Fri mornings". Null when nothing is picked. */
export function weekWords({ mornings, afternoons }: Week): string | null {
  const short = (days: Day[]) => and(DAYS.filter(({ value }) => days.includes(value)).map((day) => day.short));
  const full = mornings.filter((day) => afternoons.includes(day));
  const only = (days: Day[], word: string) => {
    const left = days.filter((day) => !full.includes(day));
    if (left.length === 0) return [];
    return [left.length === DAYS.length ? `every ${word}` : `${short(left)} ${word}s`];
  };

  const halves = and([...only(mornings, 'morning'), ...only(afternoons, 'afternoon')]);
  if (full.length === DAYS.length) return 'Free every weekday';
  if (full.length === 0) return halves && `Free ${halves}`;
  return `Free ${short(full)}${halves ? `, plus ${halves}` : ''}`;
}

/** "Mon", "Mon and Tue", "Mon, Tue and Wed". Null for an empty list. */
export function and(words: string[], join = 'and'): string | null {
  if (words.length < 2) return words[0] ?? null;
  return `${words.slice(0, -1).join(', ')} ${join} ${words[words.length - 1]}`;
}
