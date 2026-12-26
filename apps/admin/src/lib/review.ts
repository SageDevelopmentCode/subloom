// What a reviewer checks, and what an owner is told. No imports that run, so the tests can load it alone.
import type { IconName } from '@mobile/components/ui/icon-paths';

export type Decision = 'approved' | 'needs_more' | 'declined';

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

export function paperChecks(school: ByVideo): Check[] {
  return school.proof_by_video ? TOUR_CHECKS : PAPER_CHECKS;
}

export function personChecks(school: ByVideo): Check[] {
  return school.id_by_video ? CALL_CHECKS : PHOTO_CHECKS;
}

/** Everything that has to match before a school can be approved. */
export function missingChecks(school: ByVideo, ticked: readonly string[]): Check[] {
  return [...paperChecks(school), ...personChecks(school)].filter((check) => !ticked.includes(check.id));
}

export function checkLabel(id: string): string {
  return [...PAPER_CHECKS, ...TOUR_CHECKS, ...PHOTO_CHECKS, ...CALL_CHECKS].find((check) => check.id === id)?.label ?? id;
}

type Reason = {
  id: string;
  label: string;
  icon: IconName;
  /** Only offered when it can apply to how this school signed up. */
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

export function reasonLabel(id: string): string {
  return REASONS.find((reason) => reason.id === id)?.label ?? id;
}

/** A first draft of the message to the owner. The reviewer can change every word. */
export function draftMessage(decision: Decision, picked: readonly string[]): string {
  const reasons = REASONS.filter((reason) => picked.includes(reason.id));
  if (decision === 'approved' || reasons.length === 0) return '';
  if (decision === 'needs_more') return reasons.map((reason) => reason.fix).join(' ');
  return ['We could not approve your school.', ...reasons.map((reason) => reason.wrong)].join(' ');
}

export const EMAILS_OFF = 'Saved, but owner emails are not set up. Add your email service to .env.local, restart, then send again.';
export const MESSAGE_MAX = 1000;
export const NOTE_MAX = 2000;
