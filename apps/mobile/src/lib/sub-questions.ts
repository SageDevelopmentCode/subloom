import { hasDocument, type Account } from '@/lib/account';
import { createFlow, type Question } from '@/lib/flow';
import { OPEN_STATE } from '@/lib/us-states';

/** Until there is a ZIP code, count on the state being open. */
const open = ({ sub }: Account) => !sub?.state || sub.state === OPEN_STATE;
const byPhotos = (account: Account) => open(account) && !account.sub?.id_by_video;
const reference = (position: number) => (account: Account) => account.references.some((one) => one.position === position);
const sent = ({ sub }: Account) => !!sub && sub.status !== 'draft' && sub.status !== 'needs_more';

/**
 * The whole sub sign-up, in order, one screen each. Together, the steps ask for what
 * private.first_missing_sub_step checks in the database, which has the final say.
 *
 * Outside the open state nobody can be checked yet. So we don't ask for an ID or for other people's
 * details there, only for enough to know who to write to when we open.
 */
export const SUB_QUESTIONS = [
  // Having an account at all means the email was proved.
  { id: 'email', step: 1, route: '/sub/account/email', done: () => true },
  { id: 'code', step: 1, route: '/sub/account/code', done: () => true },
  { id: 'name', step: 1, route: '/sub/account/name', done: (a) => a.profile.role === 'sub' && !!a.profile.full_name },
  { id: 'mobile', step: 1, route: '/sub/account/mobile', done: (a) => !!a.profile.phone },
  {
    id: 'zip',
    step: 1,
    route: '/sub/account/zip',
    done: ({ sub }) => !!(sub?.zip && sub.state && sub.adult_confirmed_at && sub.terms_accepted_at),
  },

  { id: 'experience', step: 2, route: '/sub/about/experience', done: (a) => !!a.sub?.experience.length },
  { id: 'age-groups', step: 2, route: '/sub/about/ages', done: (a) => !!a.sub?.age_groups.length },
  { id: 'training', step: 2, route: '/sub/about/training', done: (a) => !!a.sub?.training.length },

  {
    id: 'free',
    step: 3,
    route: '/sub/week/free',
    done: ({ sub }) => !!sub && sub.free_mornings.length + sub.free_afternoons.length > 0,
  },
  { id: 'miles', step: 3, route: '/sub/week/miles', done: (a) => !!a.sub?.miles },
  { id: 'rate', step: 3, route: '/sub/week/rate', done: (a) => !!a.sub?.hourly_rate },
  { id: 'alerts', step: 3, route: '/sub/week/alerts', done: (a) => typeof a.sub?.early_alerts === 'boolean' },

  { id: 'reference-1', step: 4, route: '/sub/references/first', asks: open, done: reference(1) },
  { id: 'reference-2', step: 4, route: '/sub/references/second', asks: open, done: reference(2) },

  {
    id: 'id-check',
    step: 5,
    route: '/sub/person/id',
    asks: open,
    done: (a) => !!(a.sub?.id_by_video || a.sub?.id_photo_consent_at),
  },
  {
    id: 'photos',
    step: 5,
    route: '/sub/person/photos',
    asks: byPhotos,
    done: (a) =>
      hasDocument(a, 'id_front') &&
      (a.sub?.id_has_back === false || hasDocument(a, 'id_back')) &&
      hasDocument(a, 'selfie'),
  },
  // The last screen is the one that sends, so it is only done once that has happened. The step doesn't
  // wait for it: someone with their photos in should not read that their ID is still to do.
  { id: 'send', step: 5, route: '/sub/person/send', done: sent, extra: true },
] as const satisfies readonly Question[];

export type SubQuestionId = (typeof SUB_QUESTIONS)[number]['id'];
export type SubQuestionRoute = (typeof SUB_QUESTIONS)[number]['route'];

export const subFlow = createFlow<Question & { id: SubQuestionId; route: SubQuestionRoute }>(SUB_QUESTIONS, '/sub/person/camera');
