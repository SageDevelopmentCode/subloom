// Getting back in without the old email. Whoever does this is signed out, so all of it lives on this phone until it is
// sent: what they typed, their two photos, and the secret that lets this phone see where the request stands.
import { byPhone, type SafetyStep } from '@/lib/safety';
import { checkEmail, checkPhone, phoneDigits, type Check } from '@/lib/validate';

export type PhotoKind = 'id_front' | 'selfie';

/** Where our team is with it. Never whether the old email has an account: nobody here may know that. */
export type Standing = {
  state: 'draft' | 'waiting' | 'unreached' | 'soon' | 'done' | 'no';
  new_email: string;
  sent_at: string | null;
  decide_by: string | null;
  unreached_at: string | null;
  decided_at: string | null;
  change_at: string | null;
};

export type BackIn = {
  /** From the server, with the first code. */
  id: string | null;
  secret: string | null;
  oldEmail: string;
  /** They don't remember it, and give their phone number. */
  forgot: boolean;
  oldPhone: string;
  newEmail: string;
  /** The newest code, and where it went. */
  code: { email: string; at: number } | null;
  /** The new email they typed the right code for. */
  proven: string | null;
  /** They started a sign-up with the new email once. It goes when the account moves there. */
  unfinished: boolean;
  /** The name of the file on this phone, and if it has arrived. */
  photos: Partial<Record<PhotoKind, { file: string; sent: boolean }>>;
  /** Only once it is sent to our team. */
  standing: Standing | null;
};

export const NOTHING: BackIn = {
  id: null,
  secret: null,
  oldEmail: '',
  forgot: false,
  oldPhone: '',
  newEmail: '',
  code: null,
  proven: null,
  unfinished: false,
  photos: {},
  standing: null,
};

export const STEPS = 4;
export type Step = '/back-in/old' | '/back-in/new' | '/back-in/id' | '/back-in/selfie' | '/back-in/send';

export const same = (a: string | null, b: string | null) => !!a && a.trim().toLowerCase() === b?.trim().toLowerCase();
export const isProven = ({ proven, newEmail }: Pick<BackIn, 'proven' | 'newEmail'>) => same(proven, newEmail);

export const checkOld = ({ forgot, oldEmail, oldPhone }: Pick<BackIn, 'forgot' | 'oldEmail' | 'oldPhone'>): Check => (forgot ? checkPhone(oldPhone) : checkEmail(oldEmail));
export function checkNew({ forgot, oldEmail, newEmail }: Pick<BackIn, 'forgot' | 'oldEmail' | 'newEmail'>): Check {
  return checkEmail(newEmail) ?? (!forgot && same(oldEmail, newEmail) ? 'That is your old email. Use one you can open.' : null);
}

/** What still has to be done, in order. The last one is there when all of it is. */
export function stepsLeft(all: BackIn): Step[] {
  return [
    ...(checkOld(all) ? (['/back-in/old'] as const) : []),
    ...(checkNew(all) || !isProven(all) ? (['/back-in/new'] as const) : []),
    ...(all.photos.id_front ? [] : (['/back-in/id'] as const)),
    ...(all.photos.selfie ? [] : (['/back-in/selfie'] as const)),
    '/back-in/send',
  ];
}

/** They did something already, so it goes on from there. */
export const isStarted = (all: BackIn) => !all.standing && (!!all.newEmail || !!all.photos.id_front);

/** For asking once more. What they typed stays, and the rest is asked again. */
export const AGAIN: Partial<BackIn> = { id: null, secret: null, code: null, proven: null, unfinished: false, photos: {}, standing: null };

/** What goes to our team. */
export const oldOf = ({ forgot, oldEmail, oldPhone }: BackIn) => (forgot ? { old_phone: phoneDigits(oldPhone) } : { old_email: oldEmail.trim().toLowerCase() });

/** Our team can still say something, or the email changes by itself. */
export const isOpen = (standing: Standing | null) => !!standing && ['waiting', 'unreached', 'soon'].includes(standing.state);

export const isLate = ({ state, decide_by }: Standing, now: number) => (state === 'waiting' || state === 'unreached') && !!decide_by && Date.parse(decide_by) <= now;

const upper = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const LATE = 'Later than we said. We are on it';

/** What is done, who does the next thing, and by when. */
export function backInSteps(standing: Standing, now: number): SafetyStep[] {
  const { state, sent_at, decide_by, unreached_at, decided_at, change_at } = standing;
  const by = (iso: string | null) => (isLate(standing, now) || !iso ? LATE : `By ${byPhone(iso, now)}`);
  const asked: SafetyStep = { title: 'You asked us', line: sent_at ? upper(byPhone(sent_at, now)) : '', state: 'done' };
  if (state === 'unreached') {
    return [
      asked,
      { title: 'We called, and nobody answered', line: unreached_at ? upper(byPhone(unreached_at, now)) : '', state: 'done' },
      { title: 'We email a time for a call', line: by(decide_by), state: 'now' },
      { title: 'You are back in', line: 'Within 24 hours after the call', state: 'later' },
    ];
  }
  if (state === 'soon' || state === 'done') {
    return [
      asked,
      { title: 'We know it is you', line: decided_at ? upper(byPhone(decided_at, now)) : '', state: 'done' },
      state === 'done'
        ? { title: 'Type the code', line: 'Then you are back in', state: 'now' }
        : { title: 'You are back in', line: change_at && Date.parse(change_at) > now ? upper(byPhone(change_at, now)) : 'In a moment', state: 'now' },
    ];
  }
  return [
    asked,
    { title: 'A person checks and calls you', line: by(decide_by), state: 'now' },
    { title: 'You are back in', line: 'Right after the call', state: 'later' },
  ];
}

/** The big words, and one line under them. */
export function standingWords(standing: Standing, now: number): { title: string; line: string } {
  const { state, new_email, change_at } = standing;
  switch (state) {
    case 'unreached':
      return { title: 'We could not reach you', line: `Look at ${new_email} for a time to talk. Have your ID with you then.` };
    case 'soon':
      return change_at && Date.parse(change_at) > now
        ? { title: 'Almost there', line: `Your new email works from ${byPhone(change_at, now)}. We wait a day, so nobody else can take your account.` }
        : { title: 'Almost there', line: 'Your new email works in a moment.' };
    case 'done':
      return { title: 'Your new email works', line: `We send a code to ${new_email}, and you are in.` };
    case 'no':
      return { title: 'We could not confirm this is your account', line: 'So we did not change anything.' };
    default:
      return { title: 'We are on it', line: isLate(standing, now) ? 'This takes longer than we said. Sorry about that. You keep your place.' : 'Your days, bench and pay are safe.' };
  }
}

/** One line for the card on the sign-in screen. */
export function standingLine(standing: Standing, now: number): string {
  const { state, decide_by, change_at } = standing;
  if (state === 'done') return 'Your new email works';
  if (state === 'no') return 'We have an answer';
  if (isLate(standing, now)) return LATE;
  if (state === 'soon') return change_at && Date.parse(change_at) > now ? `Your new email works from ${byPhone(change_at, now)}` : 'Your new email works in a moment';
  if (state === 'unreached') return 'We could not reach you';
  return decide_by ? `A person checks by ${byPhone(decide_by, now)}` : 'A person checks it';
}
