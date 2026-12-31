import type { SubView } from '@/lib/school-view';
import { nextOf } from '@/lib/steps';
import { firstName } from '@/lib/sub-options';
import { and, DAYS, type Day } from '@/lib/week';

/** One school and one sub, from the invite to the bench, as `private.my_matches` sends it. */
export type Match = {
  id: string;
  /** `expired` is an invite nobody answered in time. */
  status: 'invited' | 'talking' | 'bench' | 'declined' | 'expired' | 'ended';
  days: Day[];
  reasons: Reason[];
  message: string;
  rate: number;
  invited_at: string;
  expires_at: string;
  answered_at: string | null;
  benched_at: string | null;
  ended_at: string | null;
  ended_by: 'school' | 'sub' | 'team' | null;
  /** Whether the last email about it went out. */
  emailed: boolean;
  /** Something the other side did since this person last looked. */
  unseen: boolean;
  /** Our team paused the other side, so nobody can write to them or ask them. We never say why. */
  unavailable?: boolean;
  /** The last thing said in the chat. */
  last?: { body: string; mine: boolean; at: string } | null;
  interview?: Meeting | null;
  visit?: Meeting | null;
  /** We know who ran it and when. We never know what it said. */
  check?: { ordered_at: string | null; company: string | null; finished_on: string | null; saved_at: string | null };
  /** What the school ticks off before hiring. Null for the sub. */
  hire?: Record<HireStep, boolean> | null;
  /** The school knew them already, so the two skip the interview and the visit. */
  known?: boolean;
  /** The sub asked first, and the school said yes. */
  asked?: boolean;
  /** For the school, while they are on its bench. The sub never gets any of it. */
  bench?: { paused_at: string | null; note: string | null; order: Partial<Record<Day, number>> } | null;
  /** For the school. Once it is over, only the name is left. */
  sub: SubView | OverSub | null;
  /** For the sub. */
  school: SchoolView | null;
};
/** An interview or a visit. The school offers times and the sub picks one. */
export type Meeting = {
  offered: string[];
  /** Only for an interview. */
  link: string | null;
  picked: string | null;
  /** The sub can't make any of them. */
  refused_at: string | null;
  done_at: string | null;
  /** Only for a visit. */
  skipped_at: string | null;
};
export type HireStep = 'list' | 'papers' | 'pay';
export type OverSub = Pick<SubView, 'id' | 'name' | 'ask_again_at'>;

/** What a sub may see about a school. The address comes with a visit, and the phone with the bench. */
export type SchoolView = {
  name: string;
  city: string | null;
  miles: number | null;
  age_min: number | null;
  age_max: number | null;
  kid_count: string | null;
  teaching_styles: string[];
  /** Who sent the invite. A first name until they are on the bench. */
  person: string;
  phone?: string | null;
  street?: string | null;
  street2?: string | null;
  state?: string | null;
  zip?: string | null;
};

export const REASONS = [
  { value: 'same_day', label: 'Same-day call-outs', words: 'same-day call-outs', icon: 'bell' },
  { value: 'planned', label: 'Planned days off', words: 'planned days off', icon: 'calendar' },
] as const;
export type Reason = (typeof REASONS)[number]['value'];

export const MESSAGE_MAX = 300;

export function isOpen({ status }: Pick<Match, 'status'>): boolean {
  return status === 'invited' || status === 'talking' || status === 'bench';
}

/** The whole profile, while the two are still in touch. */
export function profileOf({ sub }: Match): SubView | null {
  return sub && 'rate' in sub ? sub : null;
}

/** Who is on the other side. */
export function otherName({ sub, school }: Match): string {
  return sub?.name ?? school?.name ?? '';
}

/** The match a school has going with one sub. */
export function openMatchWith(matches: readonly Match[], subId: string): Match | undefined {
  return matches.find((match) => isOpen(match) && match.sub?.id === subId);
}

const DAY = 24 * 60 * 60 * 1000;

/** A phone's clock can run a little behind the server's, and that must not add a day. */
const CLOCKS = 5 * 60 * 1000;

/** Rounded up, so an invite never says less than what is left. */
export function daysLeft({ expires_at }: Pick<Match, 'expires_at'>, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(expires_at) - now - CLOCKS) / DAY));
}

/** "5 days to answer" */
export function timeLeft(match: Pick<Match, 'expires_at'>, now: number): string {
  const left = daysLeft(match, now);
  return left > 1 ? `${left} days to answer` : 'Last day to answer';
}

/** What a sub that asked wants, short enough for one line: "Wants to join Mon and Thu". The rate is on their page, so it only shows here when they changed it after asking. */
export function askedFor({ days, rate }: { days: readonly Day[]; rate: number }, rateNow: number): string {
  const names = days.length === DAYS.length ? 'any weekday' : and(DAYS.filter(({ value }) => days.includes(value)).map(({ short }) => short));
  return `Wants to join ${names}${rate === rateNow ? '' : ` at $${rate}`}`;
}

/** "5 days left", where there is no room for "to answer". */
export function shortTimeLeft(match: Pick<Match, 'expires_at'>, now: number): string {
  const left = daysLeft(match, now);
  return left > 1 ? `${left} days left` : 'Last day';
}

/** "Mondays and Thursdays" */
export function dayNames(days: readonly Day[]): string {
  if (days.length === DAYS.length) return 'any weekday';
  return and(DAYS.filter(({ value }) => days.includes(value)).map(({ name }) => `${name}s`)) ?? '';
}

export function reasonWords(reasons: readonly Reason[]): string {
  return and(REASONS.filter(({ value }) => reasons.includes(value)).map(({ words }) => words)) ?? '';
}

/** Follows "We". The first one they picked is enough for a hello. */
const STYLES: Record<string, string> = {
  projects: 'love projects',
  montessori: 'follow Montessori',
  classical: 'follow the classical way',
  faith: 'bring faith into our days',
  nature: 'spend a lot of time outside',
};

type Asking = { subName: string; ages: { min: number; max: number } | null; styles: readonly string[]; days: readonly Day[] };

/** A hello the school can send as it is. It follows the days they pick until they write their own. */
export function firstMessage({ subName, ages, styles, days }: Asking): string {
  const style = styles.map((one) => STYLES[one]).find(Boolean);
  const about = [ages && `teach ages ${ages.min} to ${ages.max}`, style].filter(Boolean).join(' and ');
  const one = days.length === 1 && DAYS.find(({ value }) => value === days[0]);
  const ask = one ? `Could you be our ${one.name} sub?` : days.length === 0 ? 'Could you sub for us?' : `Could you sub for us on ${dayNames(days)}?`;
  return [`Hi ${firstName(subName)}!`, about && `We ${about}.`, ask].filter(Boolean).join(' ');
}

/** One line for the list of chats: where it stands, and what is next. */
export function whereItStands(match: Match, now: number): string {
  const { status, sub, ended_by } = match;
  const asSchool = !!sub;
  const them = asSchool ? firstName(sub.name) : (match.school?.name ?? 'The school');
  switch (status) {
    case 'invited':
      return asSchool ? `Invited. ${timeLeft(match, now)}` : `Wants you on their bench. ${timeLeft(match, now)}`;
    case 'talking':
      return nextOf(match, now)!.short;
    case 'bench':
      return asSchool ? 'On your bench' : 'You are on their bench';
    case 'declined':
      return asSchool ? `${them} can't right now` : 'You said not now';
    case 'expired':
      return asSchool ? `${them} did not answer` : 'The time to answer ran out';
    case 'ended':
      if (ended_by === 'team') return 'No longer on Subloom';
      if (ended_by === (asSchool ? 'school' : 'sub')) return match.answered_at ? 'You ended this' : 'You took the invite back';
      return match.answered_at ? `${them} ended this` : 'They took the invite back';
  }
}

/** What moved last, for sorting and for the date beside a chat. */
export function lastMoved(match: Match): string {
  if (match.status === 'expired') return match.expires_at;
  if (match.ended_at) return match.ended_at;
  const moved = match.benched_at ?? match.answered_at ?? match.invited_at;
  return match.last && Date.parse(match.last.at) > Date.parse(moved) ? match.last.at : moved;
}

/** Whether it waits for whoever is looking. */
export function isYourTurn(match: Match, now: number): boolean {
  return match.status === 'invited' ? !!match.school : !!nextOf(match, now)?.yours;
}

/** A chat opens with a yes, and stays readable after it ends. */
export function hasChat({ status, answered_at }: Match): boolean {
  return status === 'talking' || status === 'bench' || (status === 'ended' && !!answered_at);
}

/** "12 Oak Street, Austin, TX 78702". Null until the sub may know it. */
export function addressOf({ street, street2, city, state, zip }: SchoolView): string | null {
  if (!street) return null;
  return [street, street2, city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

/** What needs an answer first, then what is going on, then what is over. The newest first in each. */
export function inOrder(matches: readonly Match[], now: number): { open: Match[]; over: Match[] } {
  const newest = [...matches].sort((a, b) => Date.parse(lastMoved(b)) - Date.parse(lastMoved(a)));
  const rank = (match: Match) => (match.unseen || isYourTurn(match, now) ? 0 : 1);
  return { open: newest.filter(isOpen).sort((a, b) => rank(a) - rank(b)), over: newest.filter((match) => !isOpen(match)) };
}
