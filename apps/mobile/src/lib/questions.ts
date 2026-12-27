import { hasDocument, type Account } from '@/lib/account';
import { createFlow, type Question } from '@/lib/flow';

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
  { id: 'name', step: 1, route: '/school/account/name', done: (a) => a.profile.role === 'school' && !!a.profile.full_name },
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

export const schoolFlow = createFlow<Question & { id: QuestionId; route: QuestionRoute }>(QUESTIONS, '/school/person/camera');
export const { isStepDone, firstUnfinished, lastQuestion, stepStart, questionAfter, progressAt } = schoolFlow;
