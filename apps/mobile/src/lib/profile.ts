import type { Account, Credential, Place } from '@/lib/account';
import { dayOf } from '@/lib/month';
import { credentialName, credentialState, optionOf, YEARS, yearsWords } from '@/lib/profile-options';

/** The four parts of the score, in the order their flowers stand in the garden. */
export const PARTS = ['basics', 'experience', 'credentials', 'strengths'] as const;
export type Part = (typeof PARTS)[number];

/** What each part is worth. Someone who is approved has the basics already. */
export const WORTH: Record<Part, number> = { basics: 40, experience: 20, credentials: 20, strengths: 20 };

/** The three names for a score, and the score that earns each. */
const LEVELS = [
  { name: 'Basic', at: 40 },
  { name: 'Strong', at: 60 },
  { name: 'Standout', at: 100 },
] as const;

/** Only a credential that could still be true counts. One we could not confirm, or an old card, does not. */
export function counts(credential: Credential, today = dayOf(new Date())): boolean {
  return !['not_confirmed', 'expired'].includes(credentialState(credential, today));
}

export function partsDone({ sub, places, credentials }: Account, today = dayOf(new Date())): Part[] {
  const done: Record<Part, boolean> = {
    basics: true,
    experience: places.length > 0,
    credentials: credentials.some((one) => counts(one, today)),
    strengths: !!sub?.hello && sub.great_at.length > 0,
  };
  return PARTS.filter((part) => done[part]);
}

/** The one thing that would help most right now. */
export type NextStep =
  | { kind: 'fix'; name: string; state: 'not_confirmed' | 'expired' }
  | { kind: 'part'; part: Exclude<Part, 'basics'> }
  | { kind: 'done' };

/** Something that went wrong comes first. After that, what schools care about most. */
export function nextStep(account: Account, today = dayOf(new Date())): NextStep {
  for (const one of account.credentials) {
    const state = credentialState(one, today);
    if (state === 'not_confirmed' || state === 'expired') return { kind: 'fix', name: credentialName(one), state };
  }
  const done = partsDone(account, today);
  for (const part of PARTS) if (part !== 'basics' && !done.includes(part)) return { kind: 'part', part };
  return { kind: 'done' };
}

export function scoreOf(parts: readonly Part[]): number {
  return parts.reduce((sum, part) => sum + WORTH[part], 0);
}

/** The highest name this score has reached. */
export function levelOf(score: number): (typeof LEVELS)[number]['name'] {
  return LEVELS.findLast((level) => score >= level.at)?.name ?? 'Basic';
}

/**
 * The one line schools read first: "2nd grade teacher, 8+ years". It takes the longest job, and the
 * newest of two that are as long. Null before there is one.
 */
export function headline(places: readonly Pick<Place, 'title' | 'years' | 'created_at'>[]): string | null {
  const rank = (place: Pick<Place, 'years'>) => YEARS.indexOf(optionOf(YEARS, place.years) ?? YEARS[0]);
  const [best] = [...places].sort((a, b) => rank(b) - rank(a) || b.created_at.localeCompare(a.created_at));
  return best ? `${best.title}, ${lowerFirst(yearsWords(best.years))}` : null;
}

const lowerFirst = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);
