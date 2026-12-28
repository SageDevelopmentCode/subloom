// Dates and labels. No imports that run, so the tests can load it alone.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** The app tells everyone "Usually 1 day". */
export function isLate(since: string, now = Date.now()): boolean {
  return now - Date.parse(since) > DAY;
}

/** How long ago, in the largest whole unit: "40 minutes", "3 hours", "2 days". */
export function howLong(since: string, now = Date.now()): string {
  const passed = Math.max(0, now - Date.parse(since));
  if (passed < HOUR) return count(Math.max(1, Math.floor(passed / 60000)), 'minute');
  if (passed < DAY) return count(Math.floor(passed / HOUR), 'hour');
  return count(Math.floor(passed / DAY), 'day');
}

export function count(amount: number, thing: string): string {
  return `${amount} ${thing}${amount === 1 ? '' : 's'}`;
}

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'America/Chicago' });
const dayAndTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' });

/** Central time, where the schools are, wherever this runs. */
export const formatDay = (value: string | Date) => day.format(new Date(value));
export const formatTime = (value: string | Date) => `${dayAndTime.format(new Date(value))} CT`;

type Address = { street: string | null; street2: string | null; city: string | null; state: string | null; zip: string | null };

export function addressLines({ street, street2, city, state, zip }: Address): string[] {
  const place = [city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return [[street, street2].filter(Boolean).join(', '), place].filter(Boolean);
}

export const KIDS: Record<string, string> = { '1-10': '1 to 10', '11-20': '11 to 20', '21-40': '21 to 40', '41+': '41 or more' };
/** How a school knows someone it invited by email. Follows the name of the school. */
export const KNOWN_BY: Record<string, string> = { worked_here: 'Worked there before', parent: 'A parent there', other: 'Knows them another way' };
export const ROLES: Record<string, string> = { owner: 'Owner', director: 'Director', lead_teacher: 'Lead teacher' };
export const ACCREDITED: Record<string, string> = { yes: 'Yes', no: 'No', unsure: 'Not sure' };
export const PAPERS: Record<string, string> = { proof: 'Paper', id_front: 'ID, front', id_back: 'ID, back', selfie: 'Selfie' };

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export type Status = 'draft' | 'in_review' | 'needs_more' | 'waitlist' | 'approved' | 'declined';
type Tone = 'done' | 'wait' | 'idle' | 'fix';

/** In the order the tabs show them. */
export const STATUSES: { value: Status; label: string; tone: Tone; empty: string }[] = [
  { value: 'in_review', label: 'In review', tone: 'wait', empty: 'No one is waiting for you.' },
  { value: 'needs_more', label: 'Needs them', tone: 'wait', empty: 'No one has something to fix.' },
  { value: 'draft', label: 'Started', tone: 'idle', empty: 'No unfinished sign-ups.' },
  { value: 'waitlist', label: 'Waitlist', tone: 'idle', empty: 'No one is on the waitlist.' },
  { value: 'approved', label: 'Approved', tone: 'done', empty: 'No one is approved yet.' },
  { value: 'declined', label: 'Declined', tone: 'fix', empty: 'No one was declined.' },
];

export function statusOf(value: string) {
  return STATUSES.find((status) => status.value === value) ?? STATUSES[0];
}
