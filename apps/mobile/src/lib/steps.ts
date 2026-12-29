import type { Match, Meeting } from '@/lib/match';
import { firstName } from '@/lib/sub-options';
import { and } from '@/lib/week';
import { whenWords } from '@/lib/when';

/** The steps from an invite to the bench. */
export const STEPS = ['Invite', 'Interview', 'Check', 'Visit'] as const;
/** The same for someone the school knows already. */
export const KNOWN_STEPS = ['Invite', 'Check', 'Papers'] as const;

/** The same when the sub asked first. */
const ASKED_STEPS = ['Request', ...STEPS.slice(1)];

export const stepsOf = ({ known, asked }: Pick<Match, 'known' | 'asked'>): readonly string[] => (known ? KNOWN_STEPS : asked ? ASKED_STEPS : STEPS);

export type MeetingKind = 'interview' | 'visit';

/** The one next thing between a yes and the bench. */
export type Next = {
  kind:
    | 'offer' // The school offers times.
    | 'pick' // The sub picks one.
    | 'set' // It is in the calendar.
    | 'over' // The time has come. Did it happen?
    | 'order' // The school orders the check.
    | 'running' // The company is working on it.
    | 'hire'; // The last papers.
  /** For the first four. */
  meeting?: MeetingKind;
  /** It waits for whoever is looking. */
  yours: boolean;
  title: string;
  line: string;
  /** A few words for the list of chats. */
  short: string;
};

const MINUTE = 60 * 1000;
/** A video link opens a little early, and a call can run long. */
const EARLY = 15 * MINUTE;
const LONG = 45 * MINUTE;

/** How many flowers are open on the path. An interview and a visit count once their time is set. */
export function stepsDone(match: Match): number {
  const { interview, check, visit, status, known } = match;
  if (status === 'bench') return stepsOf(match).length;
  if (known) return check?.saved_at ? 2 : 1;
  if (!interview?.picked && !interview?.done_at) return 1;
  if (!check?.saved_at) return 2;
  return visit?.picked || visit?.done_at || visit?.skipped_at ? 4 : 3;
}

/** Whether the link is worth tapping now. */
export function canJoin(meeting: Meeting | null | undefined, now: number): boolean {
  if (!meeting?.picked || !meeting.link || meeting.done_at) return false;
  const start = Date.parse(meeting.picked);
  return now >= start - EARLY && now <= start + LONG;
}

/** What comes next in a match that is going on. Null for every other one. */
export function nextOf(match: Match, now: number): Next | null {
  if (match.status !== 'talking') return null;
  const asSchool = !!match.sub;
  const them = asSchool ? firstName(match.sub!.name) : (match.school?.name ?? 'The school');
  const { interview, check, visit, known } = match;

  if (!known && !interview?.done_at) return meet('interview', interview, them, asSchool, now);
  if (!check?.saved_at) {
    if (!check?.ordered_at) {
      return asSchool
        ? { kind: 'order', yours: true, title: 'Run the background check', line: known ? 'Everyone on a bench has one, also people you know. We show you how.' : 'It has to be finished before the visit. We show you how.', short: 'Next: the background check' }
        : { kind: 'order', yours: false, title: 'A background check is next', line: `${them} runs it and pays for it.`, short: 'Next: the background check' };
    }
    return asSchool
      ? { kind: 'running', yours: false, title: 'The check is on its way', line: `The company emails ${them} a form. When the report is in, save it here.`, short: 'Waiting for the background check' }
      : { kind: 'running', yours: true, title: 'Check your email', line: 'The company sends you a form to sign for the background check.', short: 'Sign the background check form' };
  }
  if (!known && !visit?.done_at && !visit?.skipped_at) return meet('visit', visit, them, asSchool, now);
  return asSchool
    ? { kind: 'hire', yours: true, title: 'Almost there', line: `A few last things before ${them} joins your bench.`, short: 'Finish hiring' }
    : { kind: 'hire', yours: false, title: 'Almost there', line: `${them} is finishing the papers. You may need to fill some in.`, short: 'They are finishing the papers' };
}

/** What the button beside the next thing does. `more` opens the sheet that explains it. */
export type NextButton = { label: string; to: 'times' | 'check' | 'hire' | 'join' | 'more' };

/** The one button in the bar over a chat. Null while there is nothing to do but wait. */
export function buttonOf(match: Match, now: number): NextButton | null {
  const next = nextOf(match, now);
  if (!next) return null;
  const asSchool = !!match.sub;
  switch (next.kind) {
    case 'offer':
      return asSchool ? { label: 'Pick times', to: 'times' } : null;
    case 'pick':
      return asSchool ? null : { label: 'See times', to: 'more' };
    case 'set':
      return next.meeting === 'interview' && canJoin(match.interview, now) ? { label: 'Join', to: 'join' } : null;
    case 'over':
      return asSchool ? { label: 'Answer', to: 'more' } : null;
    case 'order':
      return asSchool ? { label: 'Start', to: 'check' } : null;
    case 'running':
      return asSchool ? { label: 'Save result', to: 'check' } : { label: 'See how', to: 'check' };
    case 'hire':
      return asSchool ? { label: 'Finish up', to: 'hire' } : null;
  }
}

const WORDS = {
  interview: {
    plan: 'Pick interview times',
    planLine: (name: string) => `Offer up to three. ${name} taps the one that works.`,
    next: 'An interview is next',
    nextLine: (school: string) => `${school} is choosing times for a video call. We email you when they are here.`,
    pick: 'Pick a time to talk',
    pickLine: 'It is a video call. One tap sets it for both of you.',
    name: 'Interview',
  },
  visit: {
    plan: 'Plan a visit',
    planLine: (name: string) => `Show ${name} around before you both decide.`,
    next: 'A visit is next',
    nextLine: (school: string) => `Your check is done. ${school} is choosing times to show you around.`,
    pick: 'Pick a time to visit',
    pickLine: 'See the school before you decide. One tap sets it.',
    name: 'Visit',
  },
} as const;

function meet(meeting: MeetingKind, now_: Meeting | null | undefined, them: string, asSchool: boolean, now: number): Next {
  const words = WORDS[meeting];
  const base = { meeting } as const;
  if (now_?.picked) {
    const when = whenWords(now_.picked, now);
    if (Date.parse(now_.picked) + LONG > now) {
      return { ...base, kind: 'set', yours: false, title: `${words.name} ${when}`, line: setLine(meeting, asSchool), short: `${words.name} ${when}` };
    }
    return asSchool
      ? {
          ...base, kind: 'over', yours: true, title: meeting === 'interview' ? `Did you talk to ${them}?` : `Did ${them} visit?`,
          line: meeting === 'interview' ? 'If you did, the background check is next.' : 'If it went well, a few last things are next.',
          short: meeting === 'interview' ? 'Say how the interview went' : 'Say how the visit went',
        }
      : { ...base, kind: 'over', yours: false, title: `Waiting for ${them}`, line: `They say when to go on after the ${meeting}.`, short: `Waiting for ${them}` };
  }
  const left = offersLeft(now_, now);
  if (left.length > 0 && !now_?.refused_at) {
    return asSchool
      ? { ...base, kind: 'pick', yours: false, title: `Waiting for ${them} to pick`, line: `You offered ${and(left.map((time) => whenWords(time, now)), 'or')}.`, short: `Waiting for ${them} to pick a time` }
      : { ...base, kind: 'pick', yours: true, title: words.pick, line: words.pickLine, short: words.pick };
  }
  // They were offered before, and that did not work out.
  const again = now_?.refused_at ? 'refused' : now_ && now_.offered.length > 0 ? 'passed' : null;
  if (asSchool) {
    const title = again === 'refused' ? `${them} needs another time` : again === 'passed' ? 'Those times have passed' : words.plan;
    return { ...base, kind: 'offer', yours: true, title, line: again ? 'Offer new ones. You can ask what works in the chat.' : words.planLine(them), short: again ? 'Offer new times' : words.plan };
  }
  return again
    ? { ...base, kind: 'offer', yours: false, title: 'New times are coming', line: `Tell ${them} in the chat what works for you.`, short: 'Waiting for new times' }
    : { ...base, kind: 'offer', yours: false, title: words.next, line: words.nextLine(them), short: `Waiting for ${meeting} times` };
}

function setLine(meeting: MeetingKind, asSchool: boolean): string {
  if (meeting === 'interview') return 'A button to join shows here 15 minutes before.';
  return asSchool ? 'At your school. They can see the address now.' : 'Say hi, look around and ask anything.';
}

/** The offered times that are still to come. */
export function offersLeft(meeting: Meeting | null | undefined, now: number): string[] {
  return (meeting?.offered ?? []).filter((time) => Date.parse(time) > now);
}

// Links ----------------------------------------------------------------------------------------

/** The database has the same list in `match_times`. */
const VIDEO = /^https:\/\/([a-z0-9-]+\.)*(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|facetime\.apple\.com)\/\S+$/i;

/** People copy "meet.google.com/abc" as often as the whole link. */
export function videoLink(value: string): string {
  const link = value.trim();
  return !link || /^[a-z]+:\/\//i.test(link) ? link : `https://${link}`;
}

export function checkVideoLink(value: string): string | null {
  if (!value.trim()) return 'Paste the link to your video call.';
  return VIDEO.test(videoLink(value)) && videoLink(value).length <= 500 ? null : 'Use a link from Zoom, Google Meet, Teams or FaceTime.';
}

/** "Zoom" */
export function videoName(link: string): string {
  if (/zoom\.us/i.test(link)) return 'Zoom';
  if (/google/i.test(link)) return 'Google Meet';
  return /facetime/i.test(link) ? 'FaceTime' : 'Teams';
}
