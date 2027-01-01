// When someone is worried: telling our team, and what someone hears while our team has them paused. Three pauses
// exist and they never mix. This is ours. A sub taking a break is `subs.paused_at`, and a school pausing one sub on
// its own bench is `matches.paused_at`.
import type { Account } from '@/lib/account';
import { byWords, clockAt, type SchoolDay } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';

// As the database sends it -----------------------------------------------------------------------------

export type ReportReason = 'child' | 'person' | 'place' | 'harass' | 'unsafe' | 'rude' | 'money' | 'fake' | 'other';

/** Something this person told our team. */
export type Report = {
  id: string;
  match_id: string;
  shift_id: string | null;
  reason: ReportReason;
  danger: boolean;
  made_at: string;
  read_by: string;
  read_at: string | null;
  decide_by: string;
  told_at: string | null;
  /** What our team wrote back. */
  answer: string | null;
  /** The other side is paused because of this one, right now. */
  pauses: boolean;
  /** How often they added something. */
  added: number;
  name: string;
  /** They are a sub, so a school may owe them. */
  owes: boolean;
};

/** Our team paused this person. It stays for two weeks after it ended well. Never who told us, or about which day. */
export type TeamPause = {
  id: string;
  at: string;
  decide_by: string;
  /** Someone told us something. If not, our team has a question of its own. */
  told: boolean;
  question: string | null;
  asked_at: string | null;
  /** Their side. */
  words: string | null;
  said_at: string | null;
  call_at: string | null;
  ended_at: string | null;
  ended_as: 'back' | 'off' | null;
  answer: string | null;
  /** How many booked days it took. */
  off: number;
};

/** Someone who was not approved, or has one more thing to send, asks for a person. */
export type AskKind = 'look_again' | 'not_me' | 'call';
export type TeamAsk = { kind: AskKind; at: string };

/** A day that lost its sub to a pause. `stop`: they were there already, and had to stop. */
export type Lost = { name: string; match_id: string | null; how: 'off' | 'stop' | 'check'; at: string; /** Still paused, and not taken off since. */ paused: boolean; /** The pause ended well. */ back: boolean };

// Official numbers -------------------------------------------------------------------------------------

/** The Texas Abuse Hotline, day and night: https://www.dfps.texas.gov/Contact_Us/report_abuse.asp */
export const HOTLINE = { phone: '18002525400', label: '1-800-252-5400', site: 'https://www.txabusehotline.org' } as const;

// Telling us -------------------------------------------------------------------------------------------

/** What our team treats as safety. A child, or someone in danger now, is the only thing that pauses anyone before it is read. */
export const WORRIES = [
  { value: 'child', label: 'Child hurt or at risk', icon: 'heart' },
  { value: 'person', label: 'Unsafe person', icon: 'person' },
  { value: 'place', label: 'Unsafe place', icon: 'school' },
  { value: 'harass', label: 'Harassment', icon: 'chat' },
] as const;
export const OTHER_PROBLEMS = [
  { value: 'rude', label: 'Rude or mean' },
  { value: 'money', label: 'Asked for money' },
  { value: 'fake', label: 'Not who they say' },
  { value: 'other', label: 'Something else' },
] as const;
export const WORDS_MAX = 2000;

/** Said before they send it, so a pause never comes as a surprise. */
export function beforeSending({ reason, danger, name, met }: { reason: ReportReason | null; danger: boolean; name: string; /** They had a day together that started. */ met: boolean }): { line: string; end: string | null } {
  if (met && (reason === 'child' || danger)) return { line: `We may pause ${name} right away`, end: null };
  return { line: `${name} keeps going for now`, end: 'Read in 1 day' };
}

/** "2:14 PM", or "tomorrow at 2:14 PM", on this phone's own clock. */
export const byPhone = (iso: string, now: number) => byWords(iso, -new Date(iso).getTimezoneOffset(), now);

/** Where one step stands. */
export type StepState = 'done' | 'now' | 'later';
export type SafetyStep = { title: string; line: string; state: StepState };

/** What happens with a report: what is done, who does the next thing, and by when. It says so when we are late. */
export function reportSteps(report: Report, now: number): SafetyStep[] {
  const { made_at, read_at, read_by, told_at, decide_by } = report;
  const lateToRead = !read_at && Date.parse(read_by) <= now;
  const lateToTell = !told_at && Date.parse(decide_by) <= now;
  return [
    { title: 'You told us', line: upper(byPhone(made_at, now)), state: 'done' },
    told_at || read_at
      ? { title: 'A person read it', line: upper(byPhone(read_at ?? told_at!, now)), state: 'done' }
      : { title: 'A person reads it', line: lateToRead ? 'Later than we said. We are on it' : `By ${byPhone(read_by, now)}`, state: 'now' },
    told_at
      ? { title: 'We looked into it', line: upper(byPhone(told_at, now)), state: 'done' }
      : { title: 'We tell you what we decided', line: lateToTell ? 'Later than we said. We are on it' : `By ${byPhone(decide_by, now)}`, state: read_at ? 'now' : 'later' },
  ];
}

export const isLate = ({ told_at, read_at, read_by, decide_by }: Pick<Report, 'told_at' | 'read_at' | 'read_by' | 'decide_by'>, now: number) =>
  !told_at && (Date.parse(decide_by) <= now || (!read_at && Date.parse(read_by) <= now));

/** What the other side sees and keeps, right now. */
export function otherSide(report: Report): { title: string; line: string } {
  const { name, pauses, told_at } = report;
  if (told_at) return { title: `${name} does not hear it was you`, line: 'Not now, and not later' };
  if (pauses) return { title: `${name} is paused for now`, line: 'Nobody can book them until we decide. We never say it was you' };
  return { title: `Nothing changes for ${name} yet`, line: 'A person reads it first. We never say it was you' };
}

/** The newest one about this chat that is still open. */
export const openReport = (reports: readonly Report[], match: string) => reports.find(({ match_id, told_at }) => match_id === match && !told_at);

/** One line for a list. */
export function reportLine(report: Report, now: number): string {
  if (report.told_at) return 'We looked into it';
  if (isLate(report, now)) return 'Later than we said. We are on it';
  return report.read_at ? `We tell you by ${byPhone(report.decide_by, now)}` : `A person reads it by ${byPhone(report.read_by, now)}`;
}

type Rest = Pick<SchoolDay, 'status' | 'name' | 'starts_at' | 'offset'>;

/** What a school hears when a pause takes its sub. `rest` is what we ask the bench for when someone has to stop. */
export function lostWords({ name, how, paused }: Lost, rest: Rest | null): { title: string; line: string } {
  if (how === 'stop') {
    if (rest?.status === 'booked') {
      return { title: `${firstName(rest.name ?? 'Someone')} takes over at ${clockAt(rest.starts_at, rest.offset)}`, line: `${name} stays with the kids until then.` };
    }
    const then = rest?.status === 'asking' ? 'We are asking your bench for the rest of the day.' : rest ? 'Nobody on your bench can come, so ask someone at your school.' : 'Ask someone at your school.';
    return { title: 'Someone has to take over now', line: `${name} has to stop for today. They stay with the kids until someone is there. ${then}` };
  }
  if (how === 'check') return { title: `${name} cannot come`, line: `Their background check does not reach this day. Renew it, and we can ask ${name} again.` };
  return { title: `${name} cannot come`, line: paused ? `${name} is paused on Subloom for now.` : `${name} is not on Subloom right now.` };
}

// Being paused -----------------------------------------------------------------------------------------

/** The pause that is on right now. */
export const pauseOf = (account: Pick<Account, 'pause'> | null) => (account?.pause && !account.pause.ended_at ? account.pause : null);

export function pauseWords({ told, question }: TeamPause, school: boolean): { title: string; line: string } {
  return {
    title: school ? 'Your school is paused' : 'Your profile is paused',
    line: told
      ? `Someone told us about a worry. We look into every one, before ${school ? 'more subs come' : 'you work again'}.`
      : question
        ? 'Our team has a question for you first.'
        : 'Our team has to look at something first.',
  };
}

export function pauseSteps({ at, said_at, call_at, decide_by }: TeamPause, now: number): SafetyStep[] {
  const spoke = said_at ?? call_at;
  return [
    { title: 'Paused for now', line: upper(byPhone(at, now)), state: 'done' },
    spoke ? { title: said_at ? 'You told us your side' : 'You asked us to call', line: upper(byPhone(spoke, now)), state: 'done' } : { title: 'Tell us your side', line: 'It helps us decide', state: 'now' },
    { title: 'A person decides', line: Date.parse(decide_by) <= now ? 'Later than we said. We are on it' : `By ${byPhone(decide_by, now)}`, state: spoke ? 'now' : 'later' },
  ];
}

/** Which screens someone can open. A pause and being taken off both leave what they are owed, and the way out. */
export function mayOpen(account: Account, path: string): boolean {
  // Signing up and signing in look after themselves.
  if (/^\/((start|sign-in|code|back-in|school|sub)(\/|$)|$)/.test(path)) return true;
  const status = (account.profile.role === 'sub' ? account.sub : account.school)?.status;
  if (status === 'approved' && !pauseOf(account)) return !/^\/paused(?!\/back)/.test(path);
  // The rest of the pages here are for days that are not over yet, or that someone else looks after.
  if (/^\/((pay|settings|reviews)(\/|$)|day\/(mark\/)?[0-9a-f-]{36}(\/|$))/.test(path)) return true;
  return status === 'approved' && /^\/(paused|reported|chat\/[0-9a-f-]{36}\/report)(\/|$)/.test(path);
}

export const backKey = ({ id }: Pick<TeamPause, 'id'>) => `back:${id}`;
/** The pause ended well, and this phone has not said so yet. */
export const backIsNew = (account: Pick<Account, 'pause'>, seen: readonly string[]) => account.pause?.ended_as === 'back' && !seen.includes(backKey(account.pause));

/** `status_note` of someone who was in and was taken off, as the website writes it. */
export const wasTakenOff = (note: string | null | undefined) => !!note?.startsWith('We took you off Subloom.');

export const ASKED: Record<AskKind, string> = {
  look_again: 'You asked us to look again',
  not_me: 'You told us this is not you',
  call: 'You asked us to call',
};

/** How to take a photo we can read, when that is what we asked for. */
export function photoTips(note: string | null | undefined): string[] {
  if (!note || !/photo|selfie|paper|picture|card|read it/i.test(note)) return [];
  if (/selfie|face/i.test(note)) return ['Face a window, with no hat or glasses', 'Hold the phone at eye level', 'Only you in the picture'];
  return ['Use bright light, away from shadows', 'Lay it flat, with every corner showing', 'Check that you can read the small print'];
}

/** "(512) 555-0100" as "ending in 0100". Never the whole number, as someone may look over their shoulder. */
export const endOfPhone = (phone: string | null | undefined) => phone?.replace(/\D/g, '').slice(-4) || null;

const upper = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
