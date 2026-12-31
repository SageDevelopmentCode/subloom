// What a reviewer checks, and what an owner is told. No imports that run, so the tests can load it alone.
import type { IconName } from '@mobile/components/ui/icon-paths';

export type Decision = 'approved' | 'needs_more' | 'declined';

export type Side = 'school' | 'sub';

export type Check = { id: string; label: string };

type ByVideo = { proof_by_video: boolean; id_by_video: boolean };

const PAPER_CHECKS: Check[] = [
  { id: 'name', label: 'School' },
  { id: 'address', label: 'Address' },
  { id: 'owner', label: 'Owner' },
  { id: 'date', label: 'Date' },
];
const TOUR_CHECKS: Check[] = [{ id: 'tour', label: 'I saw the school on a video call' }];
const PHOTO_CHECKS: Check[] = [
  { id: 'id_name', label: 'Name matches the ID' },
  { id: 'id_face', label: 'Same face in both' },
  { id: 'id_date', label: 'ID has not expired' },
];
const CALL_CHECKS: Check[] = [{ id: 'id_call', label: 'I checked their ID and face on a video call' }];
/** Subs work with kids, so these two are about the person and not only the ID. */
const SAFETY_CHECKS: Check[] = [
  { id: 'adult', label: '18 or older on their ID' },
  { id: 'offender', label: 'Not on the national offender list' },
];

/** Where to search for the last one. */
export const OFFENDER_SEARCH = 'https://www.nsopw.gov/';

export function paperChecks(school: ByVideo): Check[] {
  return school.proof_by_video ? TOUR_CHECKS : PAPER_CHECKS;
}

export function personChecks(school: Pick<ByVideo, 'id_by_video'>): Check[] {
  return school.id_by_video ? CALL_CHECKS : PHOTO_CHECKS;
}

/** Everything that has to match before a school can be approved. */
export function missingChecks(school: ByVideo, ticked: readonly string[]): Check[] {
  return [...paperChecks(school), ...personChecks(school)].filter((check) => !ticked.includes(check.id));
}

/** The same for a sub. References are not here: a sub can start while we wait for them. */
export function missingSubChecks(sub: Pick<ByVideo, 'id_by_video'>, ticked: readonly string[]): Check[] {
  return [...personChecks(sub), ...SAFETY_CHECKS].filter((check) => !ticked.includes(check.id));
}

export const [ADULT_CHECK, OFFENDER_CHECK] = SAFETY_CHECKS;

export function checkLabel(id: string): string {
  return [...PAPER_CHECKS, ...TOUR_CHECKS, ...PHOTO_CHECKS, ...CALL_CHECKS, ...SAFETY_CHECKS].find((check) => check.id === id)?.label ?? id;
}

export type Reason = {
  id: string;
  label: string;
  icon: IconName;
  /** Only offered when it can apply to how they signed up. */
  when: (school: ByVideo) => boolean;
  /** What to do about it, when they can try again. */
  fix: string;
  /** What was wrong, when they can't. */
  wrong: string;
};

const paper = (school: ByVideo) => !school.proof_by_video;
const photos = (school: ByVideo) => !school.id_by_video;

export const REASONS: readonly Reason[] = [
  {
    id: 'blurry',
    label: 'Too blurry',
    icon: 'camera',
    when: paper,
    fix: 'We could not read your paper. Take a new photo in bright light, with all four corners showing.',
    wrong: 'We could not read the paper you sent.',
  },
  {
    id: 'name',
    label: 'School name differs',
    icon: 'school',
    when: paper,
    fix: 'The school name you typed is not the one on your paper. Fix the name, or send a paper that shows it.',
    wrong: 'The school name did not match your paper.',
  },
  {
    id: 'address',
    label: 'Address differs',
    icon: 'listing',
    when: paper,
    fix: 'The address you typed is not the one on your paper. Fix the address, or send a paper that shows it.',
    wrong: 'The address did not match your paper.',
  },
  {
    id: 'old',
    label: 'Too old',
    icon: 'calendar',
    when: paper,
    fix: 'Your paper is out of date. Send a newer one.',
    wrong: 'The paper you sent is out of date.',
  },
  {
    id: 'fake',
    label: 'Looks fake',
    icon: 'alert',
    when: paper,
    fix: 'We could not confirm your paper. Send a different one. A lease or insurance works.',
    wrong: 'We could not confirm the paper you sent.',
  },
  {
    id: 'id_blurry',
    label: 'ID hard to read',
    icon: 'id',
    when: photos,
    fix: 'We could not read your ID. Take new photos in bright light, with no glare.',
    wrong: 'We could not read your ID.',
  },
  {
    id: 'id_name',
    label: 'ID name differs',
    icon: 'person',
    when: photos,
    fix: 'The name you typed is not the one on your ID. Type it the way your ID shows it.',
    wrong: 'Your name did not match your ID.',
  },
  {
    id: 'id_face',
    label: 'Selfie unclear',
    icon: 'smile',
    when: photos,
    fix: 'We could not match your selfie to your ID. Take a new selfie facing the light, with nothing covering your face.',
    wrong: 'We could not match your selfie to your ID.',
  },
  {
    id: 'id_old',
    label: 'ID expired',
    icon: 'card',
    when: photos,
    fix: 'Your ID has expired. Send one that is still valid.',
    wrong: 'The ID you sent has expired.',
  },
  {
    id: 'no_answer',
    label: 'No answer by phone',
    icon: 'video',
    when: (school) => school.proof_by_video || school.id_by_video,
    fix: 'We tried to call you for your video call but could not reach you. Check that your mobile number is right.',
    wrong: 'We could not reach you for a video call.',
  },
];

const ABOUT_THE_ID = REASONS.filter((reason) => reason.when === photos);

export const SUB_REASONS: readonly Reason[] = [
  ...ABOUT_THE_ID,
  {
    id: 'under_18',
    label: 'Under 18',
    icon: 'calendar',
    when: () => true,
    fix: 'Your ID says you are under 18. If that is wrong, send photos of a different ID.',
    wrong: 'You have to be 18 or older to sub.',
  },
  {
    id: 'offender',
    label: 'On offender list',
    icon: 'shield',
    when: () => true,
    fix: 'Your name came up in a search we do for everyone who works with kids. If it is someone else with your name, reply to our email, then send this again.',
    wrong: 'Your name came up in a search we do for everyone who works with kids. If it is someone else with your name, reply to our email and we will look again.',
  },
  {
    id: 'references',
    label: 'References',
    icon: 'chat',
    when: () => true,
    fix: 'We need a different reference. Name someone else who has seen you with kids.',
    wrong: 'We could not get the references we need.',
  },
  {
    ...REASONS.find((reason) => reason.id === 'no_answer')!,
    when: (sub) => sub.id_by_video,
  },
];

/** The only one that is about what happened after they were let in. */
const SAFETY: Reason = {
  id: 'safety',
  label: 'Safety',
  icon: 'flag',
  when: () => true,
  fix: 'We need to talk with you first. Reply to our email.',
  wrong: 'We looked into something we were told, and we cannot keep you on. Reply to our email if you think this is wrong.',
};
const listFor = (side: Side, wasApproved: boolean) => [...(wasApproved ? [SAFETY] : []), ...(side === 'sub' ? SUB_REASONS : REASONS)];

/** The reasons that can apply to this sign-up. */
export function reasonsFor(side: Side, signUp: Partial<ByVideo>, wasApproved = false): readonly Reason[] {
  const how = { proof_by_video: false, id_by_video: false, ...signUp };
  return listFor(side, wasApproved).filter((reason) => reason.when(how));
}

/** Every reason an answer may be saved with. */
export const allReasons = (side: Side) => listFor(side, true);

export function reasonLabel(id: string): string {
  return [SAFETY, ...REASONS, ...SUB_REASONS].find((reason) => reason.id === id)?.label ?? id;
}

/** What a decline starts with. The email leaves it out when its title already says it. */
const DECLINED: Record<Side, string> = {
  school: 'We could not approve your school.',
  sub: 'We could not approve you.',
};
const TAKEN_OFF = 'We took you off Subloom.';

/** A first draft of the message to them. The reviewer can change every word. */
export function draftMessage(decision: Decision, picked: readonly string[], side: Side = 'school', wasApproved = false): string {
  const reasons = listFor(side, wasApproved).filter((reason) => picked.includes(reason.id));
  if (decision === 'approved' || reasons.length === 0) return '';
  if (decision === 'needs_more') return reasons.map((reason) => reason.fix).join(' ');
  return [wasApproved ? TAKEN_OFF : DECLINED[side], ...reasons.map((reason) => reason.wrong)].join(' ');
}

/** Why a card or certificate could not be confirmed, and what the sub can do about it. */
export const CREDENTIAL_REASONS = [
  { id: 'blurry', label: 'Hard to read', fix: 'We could not read it. Take a new photo in bright light, with the whole card showing.' },
  { id: 'name', label: 'Name differs', fix: 'The name on it is not the one on your ID. Send one with your name, or reply to our email if you changed it.' },
  { id: 'old', label: 'Out of date', fix: 'It is past its date. Add the new one when you have it.' },
  { id: 'not_found', label: 'No record of it', fix: 'We could not find a record of it. Check the number, or send a photo of it.' },
] as const;

type Vouched = { label: string; tone: 'done' | 'fix' | 'idle'; /** What to do about it, when there is something to do. */ next: string | null };

/** How someone from a past job answered. */
export const VOUCHES: Record<string, Vouched> = {
  vouched: { label: 'Vouched', tone: 'done', next: null },
  doubts: { label: 'Has doubts', tone: 'fix', next: 'Read this, and decide if the sub can stay. The sub is not told.' },
  unknown: { label: 'Does not know them', tone: 'fix', next: 'Ask the sub about this job. They may have typed the wrong email.' },
  concern: { label: 'Safety concern', tone: 'fix', next: 'Call them today. If kids may not be safe, take the sub off first. The sub is not told.' },
};

type ReportReason = { label: string; urgent: boolean; next: string };

/** Why someone reported the other side, as the app asks it. `unsafe` is from before the app asked what kind. */
const REPORTS: Record<string, ReportReason> = {
  child: { label: 'Child hurt or at risk', urgent: true, next: 'Call the person who told us now. Ask if they called the hotline, 1-800-252-5400. Texas gives them 24 hours, and we cannot call for them.' },
  person: { label: 'Unsafe person', urgent: true, next: 'Call the person who told us today. If anyone may not be safe, pause them while you look into it.' },
  place: { label: 'Unsafe place', urgent: true, next: 'Call the person who told us today. If anyone may not be safe there, pause the school while you look into it.' },
  harass: { label: 'Harassment', urgent: true, next: 'Call the person who told us today, and read the chat.' },
  unsafe: { label: 'Feels unsafe', urgent: true, next: 'Call the person who told us today. If anyone may not be safe, pause them while you look into it.' },
  rude: { label: 'Rude or mean', urgent: false, next: 'Read the chat, and decide if both can stay.' },
  money: { label: 'Asked for money', urgent: false, next: 'Read the chat, and check who asked for what.' },
  fake: { label: 'Not who they say', urgent: false, next: 'Compare their ID with what the chat says.' },
  other: { label: 'Something else', urgent: false, next: 'Read the chat, and call them if it is not clear.' },
};

export const reasonOf = (value: string): ReportReason => REPORTS[value] ?? REPORTS.other;

/** What someone does before deciding about a report. None is a must: a chat about manners needs no hotline. */
export const reportChecks = (school: string, sub: string) => [
  { id: 'hotline', label: 'Hotline called, if it was needed' },
  { id: 'school', label: `Talked to ${school}` },
  { id: 'sub', label: `Talked to ${sub}` },
];

export type ReportDecision = 'none' | 'back' | 'keep' | 'off';
type DecisionWords = { value: ReportDecision; label: string; then: string; save: string; toSender: string; toOther: string };

/** What the team can decide about a report, and what it does. `name` is who it is about. Every message is a first draft. */
export function reportDecisions(name: string, { paused, approved }: { paused: boolean; approved: boolean }): DecisionWords[] {
  const none: DecisionWords = {
    value: 'none',
    label: 'Nothing more to do',
    then: `Closes the report. ${name} never hears about it.`,
    save: 'Close it and tell them',
    toSender: 'Thank you for telling us. We read everything and looked into it. We do not need to do more right now. Please tell us if anything changes.',
    toOther: '',
  };
  const back: DecisionWords = {
    value: 'back',
    label: `Let ${name} back`,
    then: 'Everything opens again. Days someone else took stay with them.',
    save: 'Save and tell them both',
    toSender: `Thank you for telling us. We looked into it, and ${name} can use Subloom again. You can stop working together in the app at any time.`,
    toOther: 'Thank you for waiting. We looked into it, and you can use Subloom again.',
  };
  const keep: DecisionWords = paused
    ? { value: 'keep', label: 'Keep paused', then: 'Nothing changes yet, and the report stays on your list.', save: 'Save', toSender: '', toOther: '' }
    : { value: 'keep', label: `Pause ${name} while we look`, then: `${name} cannot use Subloom for now. Booked days in the next 3 days go to someone else. The report stays on your list.`, save: `Pause ${name}`, toSender: '', toOther: '' };
  const off: DecisionWords = {
    value: 'off',
    label: `Take ${name} off Subloom`,
    then: `Ends every match and cancels every booked day of ${name}. They get an email.`,
    save: `Take ${name} off and tell them both`,
    toSender: `Thank you for telling us. We looked into it, and ${name} is not on Subloom any more.`,
    toOther: `${TAKEN_OFF} We looked into something we were told, and we cannot keep you on. Reply to our email if you think this is wrong.`,
  };
  if (paused) return [back, keep, off];
  return approved ? [none, keep, off] : [none];
}

/** What someone who was not approved asked for. */
export const ASKS: Record<string, string> = { look_again: 'Asks us to look again', not_me: 'Says the match on the list is not them', call: 'Asks us to call' };

/** Why someone may be known to us. */
export const alikeWords = (same: string[]) => `Same ${same.join(' and ')}`;


export const EMAILS_OFF = 'Saved, but emails are not set up. Add your email service to .env.local, restart, then send again.';
export const MESSAGE_MAX = 1000;
export const NOTE_MAX = 2000;

/** What the two sides of a booked day don't agree on. */
export const DISPUTES = { hours: 'Different hours', cancel: 'Late cancel', no_show: 'Did not come' } as const;

/** What a sub says is wrong with their pay. */
export const PAY_PROBLEMS = { hours: 'Wrong hours', amount: 'Wrong amount', not_paid: 'Not paid yet', other: 'Something else' } as const;
/** What the team can decide about it. */
export const PAY_ENDS = { paid: 'We said it was paid', owed: 'We said it is still owed', hours: 'We changed the hours', close: 'We closed it' } as const;
