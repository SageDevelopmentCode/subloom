// Days that fall apart: a closed school, a cancelled day and what it pays, and a sub who has to leave early.
import { checkEnds } from '@/lib/bench';
import { shortTime, type LeaveHow, type Leaving } from '@/lib/on-shift';
import { moneyWords, payCents } from '@/lib/rate';
import { clockAt, dayInside, daysInside, isOver, plusDays, schoolDays, type SchoolDay, type SubDay } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';
import { and } from '@/lib/week';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// A school cancels -------------------------------------------------------------------------------------

export const OFF_REASONS = [
  { value: 'teacher_back', label: 'The teacher is back', icon: 'person' },
  { value: 'closed', label: 'The school is closed', icon: 'school' },
  { value: 'plans', label: 'Plans changed', icon: 'calendar' },
] as const;
export type OffReason = (typeof OFF_REASONS)[number]['value'];
export type ShortPay = 'none' | 'hours' | 'day';

/** As the database sends it, with a day the school called off. */
export type Cancel = {
  reason: OffReason | null;
  /** Less than 24 hours before the start. */
  short: boolean;
  /** Null when the school was not asked. */
  pay: ShortPay | null;
  cents: number | null;
  /** Pay for short notice can be added for a week. */
  can_add: boolean;
};

type Booked = Pick<SchoolDay, 'starts_at' | 'ends_at' | 'rate'>;

/** The database has the same limit in `private.is_short`. */
export const isShort = ({ starts_at }: Pick<SchoolDay, 'starts_at'>, now: number) => Date.parse(starts_at) - now < 24 * HOUR;

const lengthOf = ({ starts_at, ends_at }: Pick<Booked, 'starts_at' | 'ends_at'>) => (Date.parse(ends_at) - Date.parse(starts_at)) / MINUTE;

/** What a choice comes to, for one day or for all of them. */
export const shortCents = (days: readonly Booked[], pay: ShortPay) =>
  pay === 'none' ? 0 : days.reduce((sum, day) => sum + payCents(day.rate ?? 0, Math.round(pay === 'day' ? lengthOf(day) : Math.min(lengthOf(day), 120))), 0);

/** The dollars are on every choice, so nobody has to work it out. Two hours is left out when that is the whole day. */
export function shortPayOptions(days: readonly Booked[]): { value: ShortPay; label: string }[] {
  const two = days.some((day) => lengthOf(day) > 120);
  return [
    { value: 'none', label: 'No' },
    ...(two ? [{ value: 'hours', label: `2 hours, ${moneyWords(shortCents(days, 'hours'))}` } as const] : []),
    { value: 'day', label: `All day, ${moneyWords(shortCents(days, 'day'))}` },
  ];
}

/** What a school can still add after it cancelled: only more than it said before. */
export function morePay(day: Booked & Pick<SchoolDay, 'cancel'>): { value: ShortPay; label: string }[] {
  const { cancel } = day;
  if (!cancel?.can_add || cancel.pay === 'day') return [];
  return shortPayOptions([day]).filter(({ value }) => value !== 'none' && value !== cancel.pay);
}

/** For the school, looking back: what it did, and why. */
export function cancelledWords(day: Pick<SchoolDay, 'cancel' | 'name'>, when: string): string {
  const why = { teacher_back: 'The teacher is back.', closed: 'You are closed.', plans: 'Plans changed.' };
  const { cancel } = day;
  return [`You cancelled ${when}.`, cancel?.reason && why[cancel.reason], cancel && `We told ${firstName(day.name ?? 'the sub')}, and it never counts against them.`].filter(Boolean).join(' ');
}

/** Why, inside a sentence for the sub. */
export function offWords({ school, cancel }: Pick<SubDay, 'school' | 'cancel'>): string {
  if (cancel?.reason === 'teacher_back') return 'The teacher is back.';
  if (cancel?.reason === 'closed') return `${school} is closed.`;
  if (cancel?.reason === 'plans') return `Plans changed at ${school}.`;
  return `${school} does not need a sub.`;
}

// The school is closed ---------------------------------------------------------------------------------

/** Two weeks of school days, and any later one with something on it. */
export function daysToClose(today: string, days: readonly SchoolDay[], closed: readonly string[]): string[] {
  const busy = days.filter(({ day, status }) => day >= today && ['booked', 'asking', 'nobody', 'handled'].includes(status)).map(({ day }) => day);
  return [...new Set([...schoolDays(today, 10), ...busy, ...closed])].filter((day) => day >= today).sort();
}

export type Closing = {
  /** Booked and not there yet: they hear it. */
  told: SchoolDay[];
  /** Of those, the ones that start in less than 24 hours. */
  short: SchoolDay[];
  /** Asked for, and nobody said yes. */
  asked: SchoolDay[];
  /** They are with the kids now, so they stay. */
  here: SchoolDay[];
};

/** What closing these days does, before anyone taps. The database works it out again. */
export function closing(days: readonly SchoolDay[], picked: readonly string[], now: number): Closing {
  const open = days.filter((day) => picked.includes(day.day) && !isOver(day, now)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const booked = open.filter((day) => day.status === 'booked');
  const told = booked.filter((day) => !day.times?.in_at && (!day.times || day.times.state === 'open'));
  return {
    told,
    short: told.filter((day) => isShort(day, now)),
    asked: open.filter(({ status }) => status === 'asking' || status === 'nobody'),
    here: booked.filter((day) => day.times?.in_at && !day.times.out_at),
  };
}

/** "Ann", "Ann and Bo", "Ann, Bo and 3 more". Someone with two days is said once. */
export function namesOf(days: readonly Pick<SchoolDay, 'name' | 'match_id'>[]): string {
  const names = [...new Map(days.map(({ name, match_id }) => [match_id ?? name, firstName(name ?? 'your sub')])).values()];
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : (and(names) ?? '');
}
export const countSubs = (days: readonly Pick<SchoolDay, 'name' | 'match_id'>[]) => new Set(days.map(({ name, match_id }) => match_id ?? name)).size;

// Leaving in the middle of a day --------------------------------------------------------------------------

export const LEAVE_HOWS = [
  { value: 'until', label: 'Until someone comes', icon: 'heart' },
  { value: 'half_hour', label: '30 minutes', icon: 'clock' },
  { value: 'ten', label: '10 minutes', icon: 'clock' },
  { value: 'now', label: 'I must go now', icon: 'alert' },
] as const satisfies readonly { value: LeaveHow; label: string; icon: string }[];

/** Under an hour, nobody comes. The database has the same limit in `private.cover_rest`. */
export const canAskRest = (day: Pick<SchoolDay, 'ends_at'>, now: number) => Date.parse(day.ends_at) - now > HOUR + 15 * MINUTE;

/** How long they can stay, for the school. */
export function staysWords({ how, leave_by }: Leaving, name: string, offset: number, now: number): string {
  if (how === 'until') return `${name} stays until someone takes over.`;
  if (how === 'now' || (leave_by && Date.parse(leave_by) <= now)) return `${name} has to go now.`;
  return `${name} can stay until ${shortTime(leave_by!, offset)}.`;
}

/** For the school: who has to leave, and what is still open. */
export function leavingWords(day: SchoolDay, now: number): { title: string; line: string } {
  const name = firstName(day.name ?? 'Your sub');
  const leaving = day.times!.leaving!;
  if (leaving.taken_at) return { title: 'Someone is with the kids', line: day.times!.out_at ? `${name} left at ${shortTime(day.times!.out_at, day.offset)}.` : `We told ${name} they can go.` };
  if (day.times!.out_at) return { title: `${name} has left`, line: 'Is someone with the kids?' };
  return { title: `${name} has to leave`, line: `${staysWords(leaving, name, day.offset, now)} Someone has to be with the kids.` };
}

/** Who comes for what is left of the day. */
export function restWords({ status, name, starts_at, offset }: Pick<SchoolDay, 'status' | 'name' | 'starts_at' | 'offset'>): string {
  if (status === 'booked') return `${firstName(name ?? 'Someone')} takes over at ${clockAt(starts_at, offset)}.`;
  return status === 'asking' ? 'We are asking your bench for the rest of the day.' : 'Nobody on your bench can come for the rest.';
}

/** For the sub: what they do now. `untold` while it is still on this phone. */
export function goingWords({ school, times, offset }: Pick<SubDay, 'school' | 'times' | 'offset'>, untold: boolean, now: number): { title: string; line: string } {
  const { how, said_at, leave_by, taken_at } = times!.leaving!;
  // On its way. Only when that takes a while is it a problem.
  if (untold && now - Date.parse(said_at) < 5000) return { title: 'Stay with the kids for now', line: `We are telling ${school}.` };
  if (untold) return { title: 'Not sent yet. Call the school', line: 'There is no connection. Stay with the kids. We keep trying.' };
  if (taken_at) return { title: 'You can go now', line: 'Someone is with the kids. Your hours so far are saved.' };
  const until = how !== 'until' && how !== 'now' && leave_by && Date.parse(leave_by) > now ? ` They know you can stay until ${shortTime(leave_by, offset)}.` : '';
  return { title: 'Stay with the kids for now', line: `${school} knows you have to leave.${until} We tell you when someone is there.` };
}

// A check that does not reach a booked day ------------------------------------------------------------------

/** Booked days that a check from this date would not cover. */
export const daysPastCheck = (days: readonly SchoolDay[], match: string, finishedOn: string, now: number) =>
  days.filter((day) => day.match_id === match && day.status === 'booked' && Date.parse(day.starts_at) > now && day.day >= checkEnds(finishedOn)).sort((a, b) => a.day.localeCompare(b.day));

const byDay = (day: string, today: string) => (day === today ? 'today' : `by ${dayInside(day, today)}`);

/** What saving an earlier date does to them, before it is saved. A new check has to be in 2 days before. */
export function pastWords(name: string, runsOut: string, past: readonly SchoolDay[], today: string): string {
  const days = [...new Set(past.map(({ day }) => day))].sort();
  const late = days.filter((day) => plusDays(day, -2) < today);
  const start = `Then ${name}'s check runs out after ${runsOut}, and ${name} is booked ${daysInside(days, today)}.`;
  if (late.length === days.length) return `${start} We ask the next sub right away.`;
  const keep = `Renew it ${byDay(plusDays(days[late.length], -2), today)}`;
  return late.length === 0 ? `${start} ${keep}, or we ask the next sub.` : `${start} We ask the next sub for ${daysInside(late, today)} right away. ${keep} to keep ${name} for the rest.`;
}

/** What is at risk, and until when it can be kept. The soonest one says when. */
export function atRiskWords(risk: readonly SchoolDay[], today: string): { title: string; line: string } {
  const [first] = [...risk].sort((a, b) => a.day.localeCompare(b.day));
  const name = firstName(first.name ?? 'Your sub');
  const many = risk.length > 1;
  return {
    title: `${many ? `${risk.length} booked days need` : '1 booked day needs'} a new check`,
    line: first.check!.late
      ? `${name}'s check runs out before ${dayInside(first.day, today)}. We are asking the next sub.`
      : `${name}'s check runs out before ${dayInside(first.day, today)}. Renew it ${byDay(first.check!.renew_by, today)} to keep ${name}, or we ask the next sub.`,
  };
}
