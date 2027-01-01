// Days a teacher is out, from both sides. Every time is said in the school's own time, wherever this phone is.
import type { Cancel } from '@/lib/gone-wrong';
import { canAnswerMark, comingWords, schoolPhase, subPhase, toCount, type Mark, type Review, type SubRating, type Times } from '@/lib/on-shift';
import { moneyWords, payCents } from '@/lib/rate';
import type { MyReview } from '@/lib/reviews';
import type { Lost } from '@/lib/safety';
import { firstName } from '@/lib/sub-options';
import { and } from '@/lib/week';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// As `private.my_days` sends it ----------------------------------------------------------------------

/** When a day starts and ends, and how many minutes the school's clock is from UTC then. */
type Hours = { day: string; starts_at: string; ends_at: string; offset: number };

export type LineState = 'waiting' | 'passed' | 'no_answer' | 'yes' | 'out' | 'next' | 'later';
/** Someone on the bench who can take this day, in the order they are asked. */
export type InLine = { match_id: string; name: string; state: LineState; asked_at: string | null; answered_at: string | null; answer_by: string | null };

export type PlanB = 'join' | 'teach' | 'call' | 'other';

/** One day of one teacher, for the school. */
export type SchoolDay = Hours & {
  id: string;
  cover_id: string;
  status: 'asking' | 'booked' | 'nobody' | 'handled' | 'cancelled';
  teacher: { id: string; name: string; room: string | null };
  has_plan: boolean;
  /** How many days were asked for together. */
  cover_days: number;
  /** Nobody could do all of them, so each is asked for by itself. */
  split: boolean;
  match_id: string | null;
  name: string | null;
  /** The sub's, only while they are there. */
  phone?: string | null;
  rate: number | null;
  booked_at: string | null;
  asked_at: string | null;
  offer: number | null;
  plan_b: PlanB | null;
  cancelled_at: string | null;
  nobody_at: string | null;
  /** Nobody is asked before this, because it is night. */
  quiet_until: string | null;
  line: InLine[];
  /** Null unless someone is booked. */
  times: Times | null;
  review: Review | null;
  /** What the sub wrote, once both are in or a week has passed. */
  their_review: Review | null;
  can_review: boolean;
  /** Everyone who was booked for it and did not come. The newest first. */
  marks: Mark[];
  /** The last sub a pause by our team took from this day. */
  lost?: Lost | null;
  /** It went off while our team had this school paused. */
  off_by_team?: boolean;
  /** The sub had to stop in the middle of the day. */
  left_at?: string | null;
  /** This is what is left of another day, or that day has a rest of its own. */
  rest_of?: string | null;
  rest?: string | null;
  /** It lost its sub once, and has another one now. */
  again?: boolean;
  /** Why the school called it off, and what that pays. */
  cancel?: Cancel | null;
  /** The background check of this sub does not reach this day. `late`: we ask the next one. */
  check?: { runs_out: string; renew_by: string; late: boolean } | null;
};

/** A school asks this sub. */
export type Ask = {
  id: string;
  match_id: string;
  status: 'waiting' | 'yes' | 'passed' | 'no_answer' | 'closed';
  pace: 'today' | 'all' | 'tomorrow' | 'later';
  rate: number;
  asked_at: string;
  answer_by: string;
  school: string;
  city: string | null;
  miles: number | null;
  age_min: number | null;
  age_max: number | null;
  offset: number;
  /** Why it can't be answered any more. */
  why: 'covered' | 'cancelled' | 'over' | 'busy' | null;
  /** When someone else said yes. Never who. */
  covered_at?: string | null;
  steps: string[];
  days: (Hours & { id: string; open: boolean })[];
};

/** A day this sub said yes to. */
export type SubDay = Hours & {
  id: string;
  match_id: string;
  status: 'booked' | 'cancelled';
  rate: number;
  booked_at: string;
  school: string;
  city: string | null;
  miles: number | null;
  cancelled_at: string | null;
  arrive: string | null;
  /** The school's, only while they are there. */
  phone?: string | null;
  has_plan: boolean;
  times: Times | null;
  review: Review | null;
  their_review: Review | null;
  can_review: boolean;
  /** Our team asked them to stop while they are there. */
  stop?: boolean;
  /** Off, because our team paused the school. */
  school_paused?: boolean;
  /** Why the school called it off, and what that pays. */
  cancel?: Cancel | null;
};

export type SchoolDays = { now: string; offset: number; days: SchoolDay[]; /** Days the school is closed, from today on. */ closed?: string[]; /** What it wrote and our team took off. Left out by an older server. */ reviews?: MyReview[] };
export type SubDays = { now: string; offset: null; asks: Ask[]; days: SubDay[]; /** Days a school says they did not work. */ marks: Mark[]; /** How many days they have worked. */ done: number; rating: SubRating | null; /** Everything schools wrote about them. Left out by an older server. */ reviews?: MyReview[] };

export type Step = { at: string; what: string };
export type Plan = { steps: Step[]; arrive: string | null; places: string | null; emergency: string | null };
export type Teacher = {
  id: string;
  name: string;
  room: string | null;
  /** "08:00" */
  starts: string;
  ends: string;
  plan: Plan | null;
  kids: { allergies: string | null; pickup: string | null } | null;
};
export type DayPlan = Plan & {
  teacher: string;
  room: string | null;
  has_kids: boolean;
  /** Only while they are clocked in. */
  kids: { allergies: string | null; pickup: string | null } | null;
};

export type Part = 'day' | 'morning' | 'afternoon';
export type CanState = 'ok' | 'asleep' | 'held' | 'busy' | 'paused' | 'away' | 'check';
export type WhoCan = { line: { match_id: string; state: CanState }[]; any: number };

// Times ----------------------------------------------------------------------------------------------

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WHOLE_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WHOLE_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A moment with the school's clock on it. Read it with the `getUTC…` functions. */
const there = (time: string | number, offset: number) => new Date(new Date(time).getTime() + offset * MINUTE);
/** A day such as "2027-01-04", read the same way. */
const dateOf = (day: string) => new Date(`${day}T00:00:00Z`);
export const plusDays = (day: string, days: number) => new Date(dateOf(day).getTime() + days * DAY).toISOString().slice(0, 10);

/** Which day it is at the school. */
export const todayAt = (now: number, offset: number) => there(now, offset).toISOString().slice(0, 10);

/** "8:00" */
function bare(date: Date): string {
  return `${date.getUTCHours() % 12 || 12}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

/** "5:51 AM" */
export function clockAt(iso: string, offset: number): string {
  const date = there(iso, offset);
  return `${bare(date)} ${date.getUTCHours() < 12 ? 'AM' : 'PM'}`;
}

/** "08:30" as "8:30 AM", or "8:30" where a list makes it clear. */
export function timeWords(time: string, short = false): string {
  const date = new Date(`2000-01-01T${time}:00Z`);
  return short ? bare(date) : `${bare(date)} ${date.getUTCHours() < 12 ? 'AM' : 'PM'}`;
}

/** "8:00 to 3:00" */
export const hoursWords = ({ starts_at, ends_at, offset }: Hours) => `${bare(there(starts_at, offset))} to ${bare(there(ends_at, offset))}`;

/** "Today", "Tomorrow" or "Thu, Jan 28" */
export function dayWords(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === plusDays(today, 1)) return 'Tomorrow';
  return dateWords(day);
}

/** "Thu, Jan 28" */
export function dateWords(day: string): string {
  const date = dateOf(day);
  return `${WEEKDAYS[date.getUTCDay()]}, ${NAMES[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** The same inside a sentence: "today", "Thu, Jan 28". */
export function dayInside(day: string, today: string): string {
  const words = dayWords(day, today);
  return words.includes(',') ? words : words.toLowerCase();
}

/** "Thursday, January 28", for a screen reader. */
export function spokenDay(day: string): string {
  const date = dateOf(day);
  return `${WHOLE_DAYS[date.getUTCDay()]}, ${WHOLE_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export const weekdayName = (day: string) => WHOLE_DAYS[dateOf(day).getUTCDay()];

/** "Today", "Thu, Jan 28", "Jan 28 and 29" or "Jan 28, 29 and Feb 1" */
export function daysWords(days: readonly string[], today: string): string {
  if (days.length === 1) return dayWords(days[0], today);
  return and(
    days.map((day, i) => {
      const date = dateOf(day);
      const same = i > 0 && days[i - 1].slice(0, 7) === day.slice(0, 7);
      return same ? String(date.getUTCDate()) : `${NAMES[date.getUTCMonth()]} ${date.getUTCDate()}`;
    })
  )!;
}

/** The same inside a sentence: "today", "Jan 28 and 29". */
export const daysInside = (days: readonly string[], today: string) => (days.length === 1 ? dayInside(days[0], today) : daysWords(days, today));

/** Days a teacher can be out, today first when it is a school day. */
export function schoolDays(today: string, count: number): string[] {
  const days: string[] = [];
  for (let i = 0; days.length < count; i++) {
    const day = plusDays(today, i);
    const weekday = dateOf(day).getUTCDay();
    if (weekday > 0 && weekday < 6) days.push(day);
  }
  return days;
}

/** Monday to Friday of the week this day is in. */
export function weekOf(day: string): string[] {
  const monday = plusDays(day, 1 - (dateOf(day).getUTCDay() || 7));
  return Array.from({ length: 5 }, (_, i) => plusDays(monday, i));
}

/** "Mon" and 4 */
export const shortParts = (day: string) => ({ weekday: WEEKDAYS[dateOf(day).getUTCDay()], number: dateOf(day).getUTCDate(), month: NAMES[dateOf(day).getUTCMonth()] });

/** "8 min left", "2 hours left". Rounded up, so it never says less than there is. */
export function timeLeft(until: string, now: number): string {
  // The clock of the server and this one are never the same to the second, and "11 min left" of 10 looks wrong.
  const left = Date.parse(until) - now - 2000;
  if (left <= 0) return 'Any moment';
  if (left <= 90 * MINUTE) return `${Math.ceil(left / MINUTE)} min left`;
  const hours = Math.round(left / HOUR);
  return hours < 24 ? `${hours} hours left` : '1 day left';
}

/** "5:51 AM", with the day when that is not today: "tomorrow at 9:00 AM". */
export function byWords(iso: string, offset: number, now: number): string {
  const day = there(iso, offset).toISOString().slice(0, 10);
  const today = todayAt(now, offset);
  return day === today ? clockAt(iso, offset) : `${dayInside(day, today)} at ${clockAt(iso, offset)}`;
}

/** Every quarter of an hour of a school day, to pick from. */
export const TIMES: readonly (readonly [string, string])[] = Array.from({ length: (19 - 6) * 4 + 1 }, (_, i) => {
  const time = `${String(6 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return [time, timeWords(time)] as const;
});

/** A quarter to an hour after the last step, for a new one. It stays inside the list. */
export function nextStepTime(steps: readonly Step[], starts: string): string {
  const last = steps.map(({ at }) => at).sort().at(-1);
  if (!last) return starts;
  const at = TIMES.findIndex(([time]) => time === last);
  return TIMES[Math.min(at < 0 ? TIMES.length - 1 : at + 3, TIMES.length - 1)][0];
}

// Pay ------------------------------------------------------------------------------------------------

export const hoursOf = (days: readonly Pick<Hours, 'starts_at' | 'ends_at'>[]) => days.reduce((sum, { starts_at, ends_at }) => sum + (Date.parse(ends_at) - Date.parse(starts_at)) / HOUR, 0);

/** "$175". Each day is rounded by itself, the way it is owed. */
export const payWords = (rate: number, days: readonly Pick<Hours, 'starts_at' | 'ends_at'>[]) => moneyWords(days.reduce((sum, day) => sum + payCents(rate, Math.round(hoursOf([day]) * 60)), 0));

/** "7 h at $25", "3 h 15 min at $25" */
export const sumWords = (rate: number, days: readonly Pick<Hours, 'starts_at' | 'ends_at'>[]) => {
  const minutes = Math.round(hoursOf(days) * 60);
  return `${[minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(' ')} at $${rate}`;
};

/** "4 miles away" */
export const milesWords = (miles: number | null) => (miles === null ? null : miles < 1 ? 'Less than a mile away' : `${miles} ${miles === 1 ? 'mile' : 'miles'} away`);

// For a school ---------------------------------------------------------------------------------------

/** "Ms. Rivera", and the room when there is one. */
export const teacherLine = ({ teacher: { name, room } }: Pick<SchoolDay, 'teacher'>) => [name, room].filter(Boolean).join(' · ');

/** The sub who is there has to stop, and the school has to find someone now. */
export const mustTakeOver = (day: SchoolDay, now: number) => day.lost?.how === 'stop' && !day.lost.back && schoolPhase(day, now) === 'here';

/** The sub said they have to leave, and nobody said yet that someone is with the kids. */
export const needsTakeOver = (day: Pick<SchoolDay, 'status' | 'times' | 'ends_at'>, now: number) => day.status === 'booked' && !!day.times?.leaving && !day.times.leaving.taken_at && !isOver(day, now);

/** A day the pause of this school took, with time left to ask again. */
export const canAskAgain = (day: SchoolDay, now: number) => day.status === 'cancelled' && Date.parse(day.ends_at) - now > 45 * MINUTE;

export const isOver = ({ ends_at }: Pick<Hours, 'ends_at'>, now: number) => Date.parse(ends_at) <= now;

/** The days asked for with this one that stand where it stands: still asking, or with the same sub. */
export const daysWith = (days: readonly SchoolDay[], day: SchoolDay): SchoolDay[] =>
  days.filter((one) => one.cover_id === day.cover_id && one.status === day.status && one.match_id === day.match_id).sort((a, b) => a.day.localeCompare(b.day));

/** The school has to do or say something about this day. */
export function needsSchool(day: SchoolDay, now: number): boolean {
  if (toCount(day.marks)) return true;
  if (day.status === 'nobody') return !isOver(day, now);
  if (day.check && !day.check.late) return true;
  return day.status === 'booked' && (['missing', 'check', 'answered'].includes(schoolPhase(day, now)) || mustTakeOver(day, now) || needsTakeOver(day, now));
}

/** The sub has to do or say something about this day. */
export function needsSub(day: SubDay, now: number): boolean {
  const phase = subPhase(day, now);
  return phase === 'soon' || phase === 'on' || day.times?.state === 'changed' || (phase === 'forgot' && day.times?.state === 'open');
}

/** One line about a booked day, for the sub's list. */
export function subLine(day: SubDay, now: number): string {
  const phase = subPhase(day, now);
  if (phase === 'soon') return 'You can clock in now';
  if (phase === 'on') return day.times?.leaving?.taken_at ? 'You can go now' : day.stop || day.times?.leaving ? 'Stay with the kids for now' : 'You are in';
  if (phase === 'forgot') return day.times?.in_at ? 'You did not clock out' : 'You did not clock in';
  if (phase === 'before') return payWords(day.rate, [day]);
  if (day.times?.state === 'changed') return 'Your hours were changed';
  if (day.times?.state === 'missed') return 'Says you did not come';
  return 'You covered it';
}

/** What needs the school, then what is going on, then the rest. */
export function inGroups(days: readonly SchoolDay[], now: number): { yours: SchoolDay[]; asking: SchoolDay[]; ready: SchoolDay[]; over: SchoolDay[] } {
  const sooner = [...days].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const yours = sooner.filter((day) => needsSchool(day, now));
  const open = sooner.filter((day) => !yours.includes(day) && (day.status !== 'cancelled' || (day.off_by_team && canAskAgain(day, now))) && !isOver(day, now));
  return {
    yours,
    asking: open.filter(({ status }) => status === 'asking'),
    ready: open.filter(({ status }) => status !== 'asking'),
    over: sooner.filter((day) => !yours.includes(day) && !open.includes(day)).reverse(),
  };
}

export const PLAN_B: readonly { value: PlanB; label: string; done: string }[] = [
  { value: 'join', label: 'Join two rooms', done: 'You are joining two rooms' },
  { value: 'teach', label: 'I will teach', done: 'You are teaching' },
  { value: 'call', label: 'Call someone I trust', done: 'You are calling someone' },
  { value: 'other', label: 'Something else', done: 'You have another plan' },
];

/** One line for the list. */
export function dayLine(day: SchoolDay, now: number): string {
  const name = day.name ? firstName(day.name) : 'A sub';
  const mark = toCount(day.marks);
  if (mark) return `${mark.name} cancelled late`;
  if (day.status === 'cancelled') return day.off_by_team ? (canAskAgain(day, now) ? 'Went off. Ask again?' : 'Went off') : 'Cancelled';
  if (day.status === 'booked') return bookedLine(day, name, now);
  if (day.status === 'nobody') return isOver(day, now) ? 'Nobody could come' : 'No one is free. Pick a backup';
  if (day.status === 'handled') return PLAN_B.find(({ value }) => value === day.plan_b)?.done ?? 'You have a plan';
  if (isOver(day, now)) return 'Nobody answered';
  const waiting = day.line.filter(({ state }) => state === 'waiting');
  if (waiting.length === 1) return `Waiting on ${firstName(waiting[0].name)}`;
  return waiting.length > 1 ? `Waiting on ${waiting.length} subs` : 'Asking your bench';
}

function bookedLine(day: SchoolDay, name: string, now: number): string {
  const phase = schoolPhase(day, now);
  if (needsTakeOver(day, now)) return day.times!.out_at ? `${name} has left. Who is with the kids?` : `${name} has to leave. Take over`;
  if (day.check && !day.check.late) return `${name} needs a new check ${day.check.renew_by === todayAt(now, day.offset) ? 'today' : `by ${dayInside(day.check.renew_by, todayAt(now, day.offset))}`}`;
  if (phase === 'coming') return comingWords(day.times, name, day.offset, now) ?? `${name} is coming`;
  if (phase === 'missing') return `${name} is not here yet`;
  if (phase === 'here') return mustTakeOver(day, now) ? `${name} has to stop. Take over now` : `${name} is here`;
  if (phase === 'check') return 'Are the hours right?';
  if (phase === 'answered') return `${name} sees the hours differently`;
  if (phase === 'changed') return `${name} is checking the hours`;
  if (phase === 'disputed') return 'Our team is looking at the hours';
  if (phase === 'missed') return `${name} did not come`;
  return `${name} covered it`;
}

/** What the school is waiting for, and what comes after it. */
export function askingWords(day: SchoolDay, now: number): { title: string; line: string; then: string; later: string | null } {
  const { line, offset } = day;
  const waiting = line.filter(({ state }) => state === 'waiting');
  const next = line.find(({ state }) => state === 'next');
  const asleep = line.filter(({ state }) => state === 'later').length;
  const later = asleep > 0 ? `${asleep} more from 7:00` : null;
  const last = 'No one left? We alert you right away';
  if (waiting.length === 0) {
    if (day.quiet_until) return { title: 'It is quiet time', line: `We start asking ${byWords(day.quiet_until, offset, now)}.`, then: next ? `${firstName(next.name)} is first` : last, later };
    return { title: 'Finding who is next', line: 'This takes a moment.', then: last, later };
  }
  if (waiting.length > 1) {
    return { title: `Waiting on ${and(waiting.map(({ name }) => firstName(name)))}`, line: 'It is close, so we asked everyone at once. The first yes gets it.', then: last, later };
  }
  const [one] = waiting;
  const name = firstName(one.name);
  return {
    title: `Waiting on ${name}`,
    line: `Asked at ${byWords(one.asked_at!, offset, now)}. On hold for you.`,
    then: next ? `No answer? We ask ${firstName(next.name)} next` : last,
    later,
  };
}

/** The thin line before asking: who is first on the left, how many on the right. */
export function whoWords({ line, any }: WhoCan, days: number, nameOf: (matchId: string) => string | undefined): { first: string; count: string; none: boolean } {
  const can = line.filter(({ state }) => state === 'ok' || state === 'asleep' || state === 'held');
  const count = Math.max(can.length, any);
  if (count === 0) return { first: 'Nobody is free then', count: 'See your options', none: true };
  // Nobody can do all of them, so each day is asked for by itself.
  if (can.length === 0 && days > 1) return { first: 'We split the days', count: `${count} can be asked`, none: false };
  const first = can.find(({ state }) => state === 'ok') ?? can[0];
  const name = nameOf(first?.match_id ?? '');
  return { first: name ? `${firstName(name)} first` : 'In your call order', count: count === 1 ? '1 can be asked' : `${count} can be asked`, none: false };
}

/** Something to send to families. No names of kids, and nothing about why. */
export function familiesMessage(day: SchoolDay, today: string): string {
  const when = dayInside(day.day, today);
  const { name } = day.teacher;
  if (day.status === 'booked') return `Hi families! ${name} is out ${when}. ${firstName(day.name ?? 'A sub')}, a sub we know and trust, is with the class. Same times as always.`;
  if (day.plan_b === 'join') return `Hi families! ${name} is out ${when}, so two rooms will learn together. Same times as always.`;
  if (day.plan_b === 'teach') return `Hi families! ${name} is out ${when}. I will be with the class myself. Same times as always.`;
  return `Hi families! ${name} is out ${when}. We have a plan for the class. Same times as always.`;
}

// For a sub ------------------------------------------------------------------------------------------

/** The days of a request that can still be taken. */
export const openDays = ({ days }: Pick<Ask, 'days'>) => days.filter(({ open }) => open);

/** Someone who let the time run out can still say yes while the day is open. */
export const canAnswer = (ask: Ask) => !ask.why && (ask.status === 'waiting' || ask.status === 'no_answer' || ask.status === 'passed') && openDays(ask).length > 0;

/** Still waiting for this sub. */
export const needsAnswer = (ask: Ask) => ask.status === 'waiting' && canAnswer(ask);

/** "Can you cover today?" */
export function askTitle(ask: Ask, now: number): string {
  const days = ask.days.map(({ day }) => day);
  const today = todayAt(now, ask.offset);
  return days.length === 1 ? `Can you cover ${dayInside(days[0], today)}?` : `Can you cover ${days.length} days?`;
}

/** When they were asked, when their time ended and when someone else said yes, so it is clear why it is gone. */
export function askTimes(ask: Ask, now: number): { icon: 'send' | 'clock' | 'check'; tint: number; title: string; line: string }[] {
  if (ask.why !== 'covered' || !ask.covered_at) return [];
  const at = (iso: string) => byWords(iso, ask.offset, now).replace(/^./, (first) => first.toUpperCase());
  const ended = Date.parse(ask.answer_by) <= Date.parse(ask.covered_at);
  return [
    { icon: 'send', tint: 2, title: 'We asked you', line: at(ask.asked_at) },
    ...(ended ? [{ icon: 'clock', tint: 1, title: 'Your time to answer ended', line: at(ask.answer_by) } as const] : []),
    { icon: 'check', tint: 4, title: 'The school covered the day', line: at(ask.covered_at) },
  ];
}

/** Why a request is over, kindly. */
export function whyWords(ask: Ask): { title: string; line: string } {
  if (ask.status === 'yes') return { title: 'You said yes', line: 'This day is on your list.' };
  if (ask.why === 'covered') return { title: 'Already covered', line: 'Someone else said yes first. This does not count against you, and other schools can still ask you.' };
  if (ask.why === 'cancelled') return { title: 'Not needed any more', line: 'The school found another way. This does not count against you.' };
  if (ask.why === 'busy') return { title: 'You are booked then', line: 'You have another day at that time.' };
  if (ask.why === 'over') return { title: 'This day is over', line: 'There is nothing to answer any more.' };
  return { title: 'This one is closed', line: 'This does not count against you.' };
}

// News -----------------------------------------------------------------------------------------------

/** Remembered by phone, so each big moment plays once. */
export const coveredKey = ({ cover_id, match_id }: Pick<SchoolDay, 'cover_id' | 'match_id'>) => `covered:${cover_id}:${match_id}`;
export const bookedKey = ({ id }: Pick<SubDay, 'id'>) => `booked:${id}`;

const RECENT = 14 * DAY;

/** A yes this phone has not shown yet. On a new phone, old ones are not news. */
export const coveredIsNew = (day: SchoolDay, seen: readonly string[], now: number) =>
  day.status === 'booked' && !!day.booked_at && schoolPhase(day, now) === 'coming' && now - Date.parse(day.booked_at) < RECENT && !seen.includes(coveredKey(day));

/** How many need them, for the dot on the tab. */
export const toAnswer = (days: SchoolDays | Pick<SubDays, 'offset' | 'asks' | 'days' | 'marks'>, now: number) =>
  days.offset === null
    ? days.asks.filter(needsAnswer).length + days.days.filter((day) => needsSub(day, now)).length + days.marks.filter((mark) => canAnswerMark(mark, now)).length
    : inGroups(days.days, now).yours.length;
