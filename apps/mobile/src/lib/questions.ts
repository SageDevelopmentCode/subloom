import { hasDocument, type Account } from '@/lib/account';

export type Step = 1 | 2 | 3 | 4 | 5;
export const STEPS: readonly Step[] = [1, 2, 3, 4, 5];

type Question = {
  id: string;
  step: Step;
  route: `/school/${string}`;
  /** False when an earlier answer makes this one pointless. */
  asks?: (account: Account) => boolean;
  done: (account: Account) => boolean;
};

const byPhotos = (account: Account) => !account.school?.id_by_video;
const inTexas = (account: Account) => account.school?.state === 'TX';
const sent = ({ school }: Account) => !!school && school.status !== 'draft' && school.status !== 'needs_more';

/**
 * The whole school sign-up, in order, one screen each. Everything that needs to know what comes
 * next, what is left, or how far along someone is reads it from here. Together, the steps ask for
 * what private.first_missing_step checks in the database, which has the final say.
 */
export const QUESTIONS = [
  // Having an account at all means the email was proved.
  { id: 'email', step: 1, route: '/school/account/email', done: () => true },
  { id: 'code', step: 1, route: '/school/account/code', done: () => true },
  { id: 'name', step: 1, route: '/school/account/name', done: (a) => !!a.profile.full_name },
  {
    id: 'mobile',
    step: 1,
    route: '/school/account/mobile',
    done: (a) => !!(a.profile.phone && a.profile.terms_accepted_at),
  },

  { id: 'school-name', step: 2, route: '/school/details/name', done: (a) => !!a.school?.name },
  {
    id: 'address',
    step: 2,
    route: '/school/details/address',
    done: ({ school }) => !!(school?.street && school.city && school.state && school.zip),
  },
  { id: 'kids', step: 2, route: '/school/details/kids', done: (a) => !!a.school?.kid_count },
  { id: 'ages', step: 2, route: '/school/details/ages', done: (a) => !!(a.school?.age_min && a.school.age_max) },
  { id: 'styles', step: 2, route: '/school/details/styles', done: (a) => !!a.school?.teaching_styles.length },

  {
    id: 'proof',
    step: 3,
    route: '/school/proof/type',
    done: (a) => !!(a.school?.proof_by_video || a.school?.proof_type),
  },
  {
    id: 'proof-file',
    step: 3,
    route: '/school/proof/file',
    asks: (a) => !a.school?.proof_by_video,
    done: (a) => hasDocument(a, 'proof'),
  },

  { id: 'role', step: 4, route: '/school/person/role', done: (a) => !!a.school?.owner_role },
  {
    id: 'id-check',
    step: 4,
    route: '/school/person/id',
    done: (a) => !!(a.school?.id_by_video || a.school?.id_photo_consent_at),
  },
  {
    id: 'photos',
    step: 4,
    route: '/school/person/photos',
    asks: byPhotos,
    done: (a) =>
      hasDocument(a, 'id_front') &&
      (a.school?.id_has_back === false || hasDocument(a, 'id_back')) &&
      hasDocument(a, 'selfie'),
  },

  {
    id: 'accredited',
    step: 5,
    route: '/school/hiring/accredited',
    asks: inTexas,
    done: (a) => !!a.school?.accreditation,
  },
  // The last screen is the one that sends, so it is only done once that has happened.
  { id: 'send', step: 5, route: '/school/hiring/send', done: sent },
] as const satisfies readonly Question[];

export type QuestionId = (typeof QUESTIONS)[number]['id'];
export type QuestionRoute = (typeof QUESTIONS)[number]['route'];
const ALL: readonly (Question & { id: QuestionId; route: QuestionRoute })[] = QUESTIONS;

/** The questions this person gets asked in a step. */
function asked(account: Account | null, step: Step) {
  return ALL.filter((q) => q.step === step && (!account || !q.asks || q.asks(account)));
}

export function isStepDone(account: Account, step: Step): boolean {
  return asked(account, step).every((q) => q.done(account));
}

export function firstUnfinished(account: Account | null) {
  if (!account) return ALL[0];
  return STEPS.flatMap((step) => asked(account, step)).find((q) => !q.done(account)) ?? null;
}

export function lastQuestion() {
  return ALL[ALL.length - 1];
}

/** Where tapping a step on the checklist goes. The email can't change, so step 1 starts at the name. */
export function stepStart(account: Account, step: Step): QuestionRoute {
  return asked(account, step).find((q) => q.id !== 'email' && q.id !== 'code')!.route;
}

/**
 * After an answer: the next question in the same step, even if it already has an answer, so a step
 * always reads the same way. At the end of a step, whatever is still missing. Null when nothing is.
 */
export function questionAfter(account: Account, id: QuestionId) {
  const { step } = ALL.find((q) => q.id === id)!;
  const rest = asked(account, step);
  // An answer can take its own question off the list, so look for what comes later in the full order.
  const order = ALL.findIndex((q) => q.id === id);
  return rest.find((q) => ALL.indexOf(q) > order) ?? firstUnfinished(account);
}

/** How far along a screen is: its step, and how much of that step is behind it, from 0 to 1. */
export function progressAt(account: Account | null, path: string): { step: Step; part: number } | null {
  // The camera belongs with the photos it takes.
  const route = path === '/school/person/camera' ? '/school/person/photos' : path;
  const at = ALL.find((q) => q.route === route);
  if (!at) return null;
  const inStep = asked(account, at.step);
  return { step: at.step, part: Math.max(inStep.indexOf(at), 0) / inStep.length };
}
