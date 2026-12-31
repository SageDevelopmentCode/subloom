// What a school owes, what it paid, and what arrived. Schools pay subs themselves. This only keeps track.
import { moneyWords } from '@/lib/rate';
import { dateWords, daysWords, sumWords, todayAt } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';
import { and } from '@/lib/week';

// As `private.my_pay` sends it -------------------------------------------------------------------------

export const HOWS = [
  { value: 'cash', label: 'Cash', short: 'cash', by: 'in cash', icon: 'cash' },
  { value: 'check', label: 'Check', short: 'check', by: 'by check', icon: 'paper' },
  { value: 'app', label: 'Payment app', short: 'app', by: 'with a payment app', icon: 'mobile' },
  { value: 'payroll', label: 'My payroll', short: 'payroll', by: 'through payroll', icon: 'listing' },
] as const;
export type How = (typeof HOWS)[number]['value'];

export type Payment = {
  id: string;
  /** Everything marked in one tap. */
  batch: string;
  cents: number;
  /** What the school said, when less than that arrived. */
  said_cents: number;
  /** Null when our team or the sub settled it. */
  how: How | null;
  paid_on: string;
  marked_at: string;
  /** `marked`: the sub has not answered. `closed`: nobody answered for a week. `missing`: it did not arrive. */
  status: 'marked' | 'got' | 'closed' | 'missing';
  answered_at: string | null;
  close_at: string;
  /** The sub gave it a few more days. */
  wait_until: string | null;
};

export type ProblemKind = 'hours' | 'amount' | 'not_paid' | 'other';
export type PayProblem = {
  id: string;
  kind: ProblemKind;
  words: string | null;
  got_cents: number | null;
  real_in: string | null;
  real_out: string | null;
  made_at: string;
  payment_id: string | null;
  school_answer: 'paid' | 'reply' | 'team' | null;
  school_words: string | null;
  school_at: string | null;
  ended_at: string | null;
  ended_by: 'school' | 'sub' | 'team' | null;
  settled: 'paid' | 'owed' | 'hours' | 'close' | null;
};

/** One day that has to be paid, or was. */
export type DayPay = {
  id: string;
  /** Null once the day itself is gone. */
  shift_id: string | null;
  match_id: string | null;
  /** The other side: a sub for the school, a school for the sub. */
  name: string;
  who: string;
  /** They deleted their account. */
  gone: boolean;
  /** `short_notice`: the school cancelled late and pays for it. Nobody worked, so there are no hours to agree on. */
  why: 'worked' | 'short_notice';
  day: string;
  came_in: string;
  went_out: string;
  /** What was booked, to pick other hours around. */
  starts_at: string | null;
  ends_at: string | null;
  offset: number;
  rate: number;
  cents: number;
  paid_cents: number;
  owed_at: string;
  /** The hours are open again, so nobody should pay yet. */
  checking: boolean;
  can_say_not_paid: boolean;
  payments: Payment[];
  /** The one that is open, or else the last one. */
  problem: PayProblem | null;
};

/** Worked, but the hours are not agreed yet. */
export type NotFinal = { id: string; day: string; name: string; state: 'open' | 'changed' | 'answered' | 'disputed' | 'unknown'; match_id: string | null; can_open: boolean };

/** `today` is the date at the school. */
export type Pay = { now: string; today: string; year: number; days: DayPay[]; waiting: NotFinal[] };

// Where a day stands -----------------------------------------------------------------------------------

/** What can be paid now. */
export const owedOf = (day: DayPay) => (day.checking ? 0 : Math.max(day.cents - day.paid_cents, 0));
/** Paid more than the hours come to, after they changed. */
export const overOf = (day: DayPay) => (day.checking ? 0 : Math.max(day.paid_cents - day.cents, 0));
export const openProblem = ({ problem }: DayPay) => (problem && !problem.ended_at ? problem : null);
export const sumOwed = (days: readonly DayPay[]) => days.reduce((sum, day) => sum + owedOf(day), 0);
export const owing = (days: readonly DayPay[]) => days.filter((day) => owedOf(day) > 0);

/** Nothing left to pay, and no question waiting. Only then is it a moment to be happy about. */
export const allPaid = ({ days }: Pick<Pay, 'days'>) => owing(days).length === 0 && !days.some((day) => day.checking || openProblem(day));

export type Owed = { who: string; name: string; match_id: string | null; days: DayPay[]; cents: number };

/** One row for each person, whoever waited longest first. */
export function byPerson(days: readonly DayPay[]): Owed[] {
  const people = new Map<string, DayPay[]>();
  for (const day of [...days].sort((a, b) => a.day.localeCompare(b.day))) people.set(day.who, [...(people.get(day.who) ?? []), day]);
  return [...people].map(([who, theirs]) => ({ who, name: theirs[0].name, match_id: theirs.find(({ match_id }) => match_id)?.match_id ?? null, days: theirs, cents: sumOwed(theirs) }));
}

/** The name of one payment. Made on the phone, so sending it twice is still one payment. It is not a secret. */
export const newBatch = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** What was marked in one tap, for one person. */
export type Paid = { key: string; batch: string; who: string; name: string; match_id: string | null; gone: boolean; days: DayPay[]; payments: Payment[]; cents: number; how: How | null; paid_on: string; status: Payment['status'] };

/** Every payment, newest first. One that did not arrive is left out, because it is owed again. */
export function paidList(days: readonly DayPay[]): Paid[] {
  const all = new Map<string, Paid>();
  for (const day of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
    for (const payment of day.payments) {
      if (payment.status === 'missing') continue;
      const key = `${payment.batch}:${day.who}`;
      const before = all.get(key);
      if (!before) {
        all.set(key, { key, batch: payment.batch, who: day.who, name: day.name, match_id: day.match_id, gone: day.gone, days: [day], payments: [payment], cents: payment.cents, how: payment.how, paid_on: payment.paid_on, status: payment.status });
        continue;
      }
      before.days.push(day);
      before.payments.push(payment);
      before.cents += payment.cents;
      // One day of it can be settled before the rest.
      if (payment.status === 'marked' || (payment.status === 'closed' && before.status === 'got')) before.status = payment.status;
    }
  }
  return [...all.values()].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.payments[0].marked_at.localeCompare(a.payments[0].marked_at) || a.name.localeCompare(b.name));
}

/** For the sub: the payments they have not answered yet, unless they said they would wait. */
export const toConfirm = (days: readonly DayPay[], now: number) =>
  paidList(days).filter(({ status, payments }) => status === 'marked' && payments.some((one) => one.status === 'marked' && !(one.wait_until && Date.parse(one.wait_until) > now)));

/** How many things about pay need them, for the dot on the tab. */
export function payToDo(pay: Pay, school: boolean, now: number): number {
  const problems = pay.days.filter((day) => openProblem(day));
  if (!school) return toConfirm(pay.days, now).length + problems.filter(({ problem }) => problem!.school_answer === 'reply').length;
  return byPerson(owing(pay.days).filter((day) => !openProblem(day))).length + problems.filter((day) => schoolMustAnswer(day)).length;
}

/** Nobody at the school has said anything about it yet. */
export function schoolMustAnswer(day: DayPay): boolean {
  const problem = openProblem(day);
  return !!problem && !problem.school_answer && !day.gone;
}

// Totals -----------------------------------------------------------------------------------------------

export const PERIODS = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;
export type Period = (typeof PERIODS)[number]['value'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The Monday of the week this date is in. */
function mondayOf(date: string): string {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7));
  return at.toISOString().slice(0, 10);
}

/** By the date it was paid. Dates are the school's own, so nothing moves to another day on a phone somewhere else. */
export function isIn(period: Period, date: string, today: string): boolean {
  if (period === 'year') return date.slice(0, 4) === today.slice(0, 4);
  if (period === 'month') return date.slice(0, 7) === today.slice(0, 7);
  return mondayOf(date) === mondayOf(today);
}

export const paidIn = (paid: readonly Paid[], period: Period, today: string) => paid.filter(({ paid_on }) => isIn(period, paid_on, today));
export const sumPaid = (paid: readonly Paid[]) => paid.reduce((sum, { cents }) => sum + cents, 0);

/** "This week", "January", "2027" */
export const periodWords = (period: Period, today: string) => (period === 'week' ? 'This week' : period === 'month' ? MONTHS[Number(today.slice(5, 7)) - 1] : today.slice(0, 4));

// In words ---------------------------------------------------------------------------------------------

export const howOf = (how: How | null) => HOWS.find(({ value }) => value === how) ?? null;

/** "7 h 8 min at $25", or "Short notice, 2 h at $25" */
export const workedWords = ({ why, rate, came_in, went_out }: Pick<DayPay, 'why' | 'rate' | 'came_in' | 'went_out'>) =>
  `${why === 'short_notice' ? 'Short notice, ' : ''}${sumWords(rate, [{ starts_at: came_in, ends_at: went_out }])}`;

/** "Thu, Jan 28", "Jan 28 and 29" or "5 days" */
export function whichDays(days: readonly { day: string }[]): string {
  const all = [...new Set(days.map(({ day }) => day))].sort();
  // Today is a date here too: this is something to look back at.
  return all.length > 3 ? `${all.length} days` : all.length === 1 ? dateWords(all[0]) : daysWords(all, all[0]);
}

/** Under a name. One day says how it adds up, and more say which. */
export function owedLine(days: readonly DayPay[]): string {
  if (days.length > 1) return whichDays(days);
  const [day] = days;
  const rest = owedOf(day) > 0 && day.paid_cents > 0;
  return `${dateWords(day.day)} · ${rest ? `the rest of ${moneyWords(day.cents)}` : workedWords(day)}`;
}

export const countDays = (count: number) => (count === 1 ? '1 day' : `${count} days`);

/** What is missing before a day can be paid. */
export function notFinalLine({ state, name }: NotFinal, school: boolean): string {
  const who = firstName(name);
  if (state === 'disputed') return 'Our team is looking at the hours';
  if (school) {
    if (state === 'open' || state === 'answered') return 'Check the hours';
    if (state === 'changed') return `${who} is checking the hours`;
    return 'Nobody said the hours';
  }
  if (state === 'changed') return 'Check the hours';
  if (state === 'open') return 'The school checks the hours';
  if (state === 'answered') return 'The school is looking again';
  return 'Add your hours';
}

/** Where a payment stands, from either side. */
export function paidLine({ status, name, gone, cents, payments }: Paid, school: boolean): string {
  const short = payments.reduce((sum, { said_cents }) => sum + said_cents, 0) > cents;
  const who = firstName(name);
  if (status === 'marked') return school ? `Waiting for ${who}` : 'Did you get it?';
  if (status === 'closed') return gone ? 'Paid' : 'Marked paid';
  if (short) return school ? `${who} got part of it` : 'You got part of it';
  return school ? `${who} got it` : 'You got it';
}

export const PROBLEMS = [
  { value: 'hours', label: 'Wrong hours', icon: 'clock' },
  { value: 'amount', label: 'Wrong amount', icon: 'cash' },
  { value: 'not_paid', label: 'Not paid yet', icon: 'calendar' },
  { value: 'other', label: 'Other', icon: 'dots' },
] as const;

/** What the sub said, in one line for the school. */
export function problemLine({ kind, got_cents: got }: PayProblem, name: string): string {
  const who = firstName(name);
  if (kind === 'hours') return `${who} has other hours`;
  if (kind === 'amount') return got ? `${who} got ${moneyWords(got)}` : `${who} says the amount is wrong`;
  if (kind === 'not_paid') return `${who} did not get it yet`;
  return `${who} has a question`;
}

/** How it ended, for both. */
export function endedLine({ ended_by: by, settled }: PayProblem): string {
  if (by === 'sub') return 'It is fixed';
  if (by === 'school') return 'The school used the new hours';
  if (settled === 'paid') return 'Our team says it was paid';
  if (settled === 'owed') return 'Our team says it is still owed';
  if (settled === 'hours') return 'Our team changed the hours';
  return 'Our team looked, and nothing changes';
}

/** "150" or "150.5" as cents. Null for anything that is not an amount. */
export function centsOf(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '');
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** The dates it can have been paid on, today first: never before the last day worked. Pay for short notice can come before the day itself. */
export function payDates(days: readonly Pick<DayPay, 'why' | 'day' | 'owed_at' | 'offset'>[], today: string): string[] {
  const first = ({ why, day, owed_at, offset }: (typeof days)[number]) => (why === 'worked' ? day : [day, todayAt(Date.parse(owed_at), offset)].sort()[0]);
  const last = days.map(first).sort().at(-1) ?? today;
  const dates: string[] = [];
  const at = new Date(`${today}T00:00:00Z`);
  while (dates.length < 60) {
    const date = at.toISOString().slice(0, 10);
    if (date < last) break;
    dates.push(date);
    at.setUTCDate(at.getUTCDate() - 1);
  }
  return dates;
}

/** "Your days", "Sam", "Sam and Ann" or "3 subs" */
export function peopleWords(people: readonly { name: string }[]): string {
  const names = [...new Set(people.map(({ name }) => firstName(name)))];
  return people.length > 2 || names.length < people.length ? `${people.length} subs` : and(names)!;
}

// News -------------------------------------------------------------------------------------------------

export const paidUpKey = (batch: string) => `paidup:${batch}`;
/** The last day is paid, but a question is still open. */
export const paidUpWaitsKey = (batch: string) => `paidup-waits:${batch}`;
export const gotKey = (batch: string) => `got:${batch}`;
export const fruitKey = (batch: string) => `fruit:${batch}`;
export const confirmedKey = (batch: string) => `confirmed:${batch}`;

// The pay list -----------------------------------------------------------------------------------------

/** A spreadsheet runs what starts with one of these, so it is kept as words. */
const cell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Every payment of the year, one line for each day. For their own records, and not a tax form. */
export function payList(days: readonly DayPay[], school: boolean, year: number): string {
  const rows = days.flatMap((day) =>
    day.payments.filter(({ status, paid_on }) => status !== 'missing' && paid_on.startsWith(`${year}-`)).map((payment) => ({ day, payment }))
  );
  rows.sort((a, b) => a.payment.paid_on.localeCompare(b.payment.paid_on) || a.day.day.localeCompare(b.day.day));
  const lines = rows.map(({ day, payment }) => [
    day.name, day.day, String(Math.round((Date.parse(day.went_out) - Date.parse(day.came_in)) / 36_000) / 100), String(day.rate), (payment.cents / 100).toFixed(2),
    payment.paid_on, howOf(payment.how)?.label ?? '', payment.status === 'got' ? 'Yes' : 'Not answered',
  ]);
  const head = [school ? 'Sub' : 'School', 'Day worked', 'Hours', 'Dollars an hour', 'Paid before taxes', 'Paid on', 'How', school ? 'Sub got it' : 'You got it'];
  return [head, ...lines, ['Total', '', '', '', (rows.reduce((sum, { payment }) => sum + payment.cents, 0) / 100).toFixed(2), '', '', '']].map((line) => line.map(cell).join(',')).join('\r\n');
}

