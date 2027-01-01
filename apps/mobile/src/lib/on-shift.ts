// The day itself, from both sides: on the way, there, gone, and the hours both agree on.
import { firstName } from '@/lib/sub-options';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// As the database sends it -----------------------------------------------------------------------------

export type OnWay = 'almost' | 'late_10' | 'late_20';
export type Went = 'good' | 'happened';

/** What happened on a booked day. */
export type Times = {
  /** When they should be there. Later than the start for someone who said so, or who said yes late. */
  due_at: string;
  sure_at: string | null;
  on_way: OnWay | null;
  on_way_at: string | null;
  in_at: string | null;
  in_by: 'sub' | 'school' | null;
  out_at: string | null;
  /** They changed a time by hand. */
  fixed: boolean;
  went: Went | null;
  note: string | null;
  told_late_at: string | null;
  /** `changed`: the sub answers the school. `answered`: the school answers the sub. `disputed`: our team looks. */
  state: 'open' | 'changed' | 'answered' | 'disputed' | 'agreed' | 'missed' | 'unknown';
  said_in: string | null;
  said_out: string | null;
  said_words: string | null;
  said_at: string | null;
  sub_words: string | null;
  sub_said_at: string | null;
  final_in: string | null;
  final_out: string | null;
  agreed_by: 'school' | 'sub' | 'time' | 'team' | null;
  /** They have to leave before the end. Null once they can stay after all. */
  leaving?: Leaving | null;
};

export type LeaveHow = 'until' | 'half_hour' | 'ten' | 'now';
/** Never why. `taken_at`: someone is with the kids. */
export type Leaving = { how: LeaveHow; said_at: string; leave_by: string | null; taken_at: string | null };

export type SchoolAnswer = 'yes' | 'somewhat' | 'no';
export type SchoolQuestion = 'plan' | 'friendly' | 'safe' | 'described';
export type SubTag = 'on_time' | 'plan' | 'notes' | 'kids' | 'late' | 'no_plan' | 'left_early' | 'hard_time';
export type Review = {
  stars?: number;
  tags?: SubTag[];
  answers?: Record<SchoolQuestion, SchoolAnswer>;
  /** Only in their own. The other side never hears it. */
  again?: boolean;
  /** Our team took it off. The other side gets nothing else of it. */
  removed?: boolean;
};

/** A booked day someone did not work. */
export type Mark = {
  id: string;
  shift_id: string;
  kind: 'cancel' | 'no_show';
  name: string;
  school: string;
  day: string;
  starts_at: string;
  ends_at: string;
  offset: number;
  made_at: string;
  /** Less than a day before. Anything earlier never counts. */
  short: boolean;
  /** What the school said. Null until it does. */
  counted: boolean | null;
  answer: MarkAnswer | null;
  answer_by: string | null;
  counts: boolean;
  with_team: boolean;
  settled: 'school' | 'sub' | null;
};
export type MarkAnswer = 'was_there' | 'told_first' | 'they_cancelled' | 'right';

type Hours = { starts_at: string; ends_at: string };
type Booked = Hours & { status: string; times: Times | null };

// Where a day stands -----------------------------------------------------------------------------------

/** They can clock in this long before the start. The database has the same limit in `private.clock_in`. */
const EARLY = 30 * MINUTE;
/** After this they fill in their times by hand. */
const LONG_AFTER = 4 * HOUR;

/** For the sub. `soon`: clocking in is open. `forgot`: the day is over and a time is missing. */
export type SubPhase = 'off' | 'before' | 'soon' | 'on' | 'forgot' | 'done';

export function subPhase({ status, times, starts_at, ends_at }: Booked, now: number): SubPhase {
  if (status === 'cancelled') return 'off';
  const over = now >= Date.parse(ends_at);
  if (!times) return over ? 'done' : 'before';
  if (times.out_at || (times.state !== 'open' && times.state !== 'unknown')) return 'done';
  if (times.in_at) return now < Date.parse(ends_at) + LONG_AFTER ? 'on' : 'forgot';
  if (over) return 'forgot';
  return now >= Date.parse(starts_at) - EARLY ? 'soon' : 'before';
}

/** For the school. `missing`: ten minutes late without a word. `check`: over, and nobody said the hours are right. */
export type SchoolPhase = 'coming' | 'missing' | 'here' | 'check' | 'changed' | 'answered' | 'disputed' | 'agreed' | 'missed' | 'unknown';

export function schoolPhase({ times, ends_at }: Booked, now: number): SchoolPhase {
  const over = now >= Date.parse(ends_at);
  if (!times) return over ? 'agreed' : 'coming';
  if (times.state !== 'open') return times.state;
  if (times.out_at || over) return 'check';
  if (times.in_at) return 'here';
  return now >= Date.parse(times.due_at) + 10 * MINUTE ? 'missing' : 'coming';
}

/** A late cancel the school has not said anything about. */
export const toCount = (marks: readonly Mark[]): Mark | undefined => marks.find(({ kind, short, counted }) => kind === 'cancel' && short && counted === null);

/** They have two days to give their side. */
export const canAnswerMark = ({ counted, answer, answer_by }: Mark, now: number) => counted === true && answer === null && !!answer_by && Date.parse(answer_by) > now;

/** The hours a school checks: what the clock says, or else what was booked. Someone who left early without a clock out ends when they went. */
export const claimed = ({ times, starts_at, ends_at }: Booked) => ({ from: times?.in_at ?? toMinute(starts_at), to: times?.out_at ?? toMinute([ends_at, times?.leaving?.taken_at, times?.leaving?.leave_by].filter((at) => !!at).sort((a, b) => Date.parse(a!) - Date.parse(b!))[0]!) });

/** The hours that count, once they are settled. */
export const settled = (times: Times | null) => (times?.state === 'agreed' && times.final_in && times.final_out ? { from: times.final_in, to: times.final_out } : null);

const toMinute = (iso: string) => new Date(Math.floor(Date.parse(iso) / MINUTE) * MINUTE).toISOString();
export const sameMinute = (a: string, b: string) => toMinute(a) === toMinute(b);

// Times to pick from -----------------------------------------------------------------------------------

/** "07:56" on the school's clock. */
export const timeOf = (iso: string, offset: number) => new Date(Date.parse(iso) + offset * MINUTE).toISOString().slice(11, 16);
/** The other way around, on that day. */
export const atTime = (day: string, time: string, offset: number) => new Date(Date.parse(`${day}T${time}:00Z`) - offset * MINUTE).toISOString();

/** Every five minutes around a time, with the exact one among them. None in the future. */
export function timesAround(iso: string, offset: number, now: number, before: number, after: number): string[] {
  const middle = Date.parse(iso);
  const step = 5 * MINUTE;
  const times = new Set([timeOf(iso, offset)]);
  for (let at = Math.ceil((middle - before * MINUTE) / step) * step; at <= Math.min(middle + after * MINUTE, now); at += step) times.add(timeOf(new Date(at).toISOString(), offset));
  return [...times].sort();
}

// In words ---------------------------------------------------------------------------------------------

/** "7:56" */
export function shortTime(iso: string, offset: number): string {
  const [hours, minutes] = timeOf(iso, offset).split(':');
  return `${Number(hours) % 12 || 12}:${minutes}`;
}

/** "7:56 to 3:04" */
export const spanWords = ({ from, to }: { from: string; to: string }, offset: number) => `${shortTime(from, offset)} to ${shortTime(to, offset)}`;

/** What the school sees while it waits. */
export function comingWords(times: Times | null, name: string, offset: number, now: number): string | null {
  if (!times || times.in_at) return null;
  if (times.on_way === 'almost') return `${name} is almost there`;
  if (times.on_way) return `Running late, about ${shortTime(times.due_at, offset)}`;
  if (now >= Date.parse(times.due_at)) return `Due at ${shortTime(times.due_at, offset)}. No clock in yet`;
  return times.sure_at ? `${name} confirmed for the day` : null;
}

/** For the school, about a mark that is still on the way to being settled, or is. */
export function markWords(mark: Mark): string {
  const { kind, name } = mark;
  const what = kind === 'cancel' ? `${name} cancelled late` : `${name} did not come`;
  if (mark.counted === false) return kind === 'cancel' && mark.short ? `${name} cancelled. It does not count` : `${name} cancelled`;
  if (mark.counted === null) return `${name} cancelled`;
  if (mark.with_team) return `${what}. ${name} says otherwise, so our team looks`;
  if (mark.counts) return `${what}. It is on their record`;
  if (mark.settled === 'sub') return `${what}. Our team took it off`;
  return `${what}. ${name} can still answer`;
}

/** What the other side can say about a day it did not work, by what happened. */
export const markAnswers = (kind: Mark['kind']): readonly { value: MarkAnswer; label: string }[] => [
  ...(kind === 'no_show' ? [{ value: 'was_there', label: 'I was there' } as const] : []),
  { value: 'told_first', label: kind === 'no_show' ? 'I told them first' : 'We agreed on it' },
  { value: 'they_cancelled', label: 'They cancelled' },
  { value: 'right', label: 'They are right' },
];

export const REASONS = [
  { value: 'sick', label: 'I am sick', icon: 'heart' },
  { value: 'family', label: 'Family', icon: 'home' },
  { value: 'travel', label: 'Car or travel', icon: 'pin' },
  { value: 'other', label: 'Something else', icon: 'dots' },
] as const;
export type Reason = (typeof REASONS)[number]['value'];

export const QUESTIONS: readonly { value: SchoolQuestion; label: string }[] = [
  { value: 'plan', label: 'Clear plan' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'safe', label: 'Felt safe' },
  { value: 'described', label: 'As described' },
];
export const ANSWERS: readonly { value: SchoolAnswer; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'somewhat', label: 'Partly' },
  { value: 'no', label: 'No' },
];

export const WENT_WELL: readonly { value: SubTag; label: string }[] = [
  { value: 'on_time', label: 'On time' },
  { value: 'plan', label: 'Followed the plan' },
  { value: 'notes', label: 'Good notes' },
  { value: 'kids', label: 'Great with kids' },
];
export const WENT_WRONG: readonly { value: SubTag; label: string }[] = [
  { value: 'late', label: 'Came late' },
  { value: 'no_plan', label: 'Skipped the plan' },
  { value: 'left_early', label: 'Left early' },
  { value: 'hard_time', label: 'Hard time with kids' },
];
export const tagWords = (tags: readonly SubTag[]) => [...WENT_WELL, ...WENT_WRONG].filter(({ value }) => tags.includes(value)).map(({ label }) => label);

/** One or two stars. Then we ask what went wrong. */
export const isLow = (stars: number) => stars < 3;

export type SubRating = { stars: number; count: number };
export type SchoolRating = { again: number; count: number };
/** "4.8 from 5 schools" would be wrong: one school can write more than once. */
export const starWords = ({ stars, count }: SubRating) => `${stars.toFixed(1)} · ${count} reviews`;
export const againWords = ({ again, count }: SchoolRating) => `${again} of ${count} would go back`;

// A tap without a connection ---------------------------------------------------------------------------

/** What this phone still has to tell the server. */
export type Tap = {
  shift: string;
  in_at?: string;
  /** Null takes back one that was not sent. */
  leave?: { how: LeaveHow; at: string } | null;
  out?: { at: string; came_in: string | null; went: Went | null; note: string };
};

/** A new tap on top of what is already waiting. The first time they clocked in stays, and the last word about leaving counts. */
export function withTap(waiting: readonly Tap[], tap: Tap): Tap[] {
  const before = waiting.find(({ shift }) => shift === tap.shift);
  const all: Tap = { ...tap, in_at: before?.in_at ?? tap.in_at, leave: (tap.leave === undefined ? before?.leave : tap.leave) ?? undefined, out: before?.out ?? tap.out };
  return [...waiting.filter((one) => one !== before), ...(all.in_at || all.leave || all.out ? [all] : [])];
}

const STAYS: Record<LeaveHow, number | null> = { until: null, half_hour: 30, ten: 10, now: 0 };

/** The same as the database makes of it. */
export function leavingFrom({ how, at }: NonNullable<Tap['leave']>, ends_at: string): Leaving {
  const stays = STAYS[how];
  return { how, said_at: at, leave_by: stays === null ? null : new Date(Math.min(Date.parse(at) + stays * MINUTE, Date.parse(ends_at))).toISOString(), taken_at: null };
}

/** Shows a day the way it will be once the taps have arrived. */
export function tapped<T extends { id: string; ends_at: string; times: Times | null }>(day: T, waiting: readonly Tap[]): T {
  const tap = waiting.find(({ shift }) => shift === day.id);
  if (!tap || !day.times) return day;
  const in_at = tap.out?.came_in ?? day.times.in_at ?? tap.in_at ?? null;
  return {
    ...day,
    times: { ...day.times, leaving: tap.leave ? leavingFrom(tap.leave, day.ends_at) : day.times.leaving, in_at, in_by: day.times.in_by ?? 'sub', out_at: day.times.out_at ?? tap.out?.at ?? null, went: day.times.went ?? tap.out?.went ?? null, note: day.times.note ?? (tap.out?.note || null) },
  };
}

// The shift done moment ----------------------------------------------------------------------------------

/** Which flower of their row a day is, counted from the first day they ever worked. Null when they did not work it. */
export function placeInRow(days: readonly { id: string; starts_at: string; times: Times | null }[], done: number, id: string): number | null {
  const worked = days.filter(({ times }) => times && (times.out_at || times.state === 'agreed') && times.state !== 'missed').sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const at = worked.findIndex((day) => day.id === id);
  return at < 0 ? null : Math.max(done - 1 - at, 0);
}

export const doneKey = (shift: string) => `done:${shift}`;
/** These get the full bloom. */
const BIG = [1, 10, 25];
export const isBig = (count: number) => BIG.includes(count);

/** Short, and about them. Never about points. */
export function doneWords(count: number, name: string | null): { title: string; line: string } {
  const you = name ? `, ${firstName(name)}` : '';
  if (count <= 1) return { title: 'Your first day is\u00a0done!', line: 'The first flower in your row.' };
  if (isBig(count)) return { title: `${count}\u00a0days\u00a0done!`, line: `Look at your row${you}.` };
  return { title: `Well done${you}!`, line: `${count} flowers in your row now.` };
}
