import type { Account } from '@/lib/account';
import { dayOf } from '@/lib/month';
import { partsDone, scoreOf, type Part } from '@/lib/profile';
import { credentialName, credentialState } from '@/lib/profile-options';

/** Something worth celebrating. `key` is remembered, so each one plays once on this phone. */
export type Moment = { key: string } & (
  | { kind: 'standout' }
  | { kind: 'strong' }
  | { kind: 'vouched'; name: string; title: string }
  | { kind: 'checked'; name: string }
  | { kind: 'part'; part: Part }
);

/** Everything that happened since they last looked, biggest first. Only the first one moves. */
export function dueMoments(account: Account, seen: readonly string[], today = dayOf(new Date())): Moment[] {
  const parts = partsDone(account, today);
  const score = scoreOf(parts);
  const all: Moment[] = [];
  if (score === 100) all.push({ key: 'standout', kind: 'standout' });
  if (score >= 60) all.push({ key: 'strong', kind: 'strong' });
  for (const { title, vouch } of account.places) {
    if (vouch?.vouched_at) all.push({ key: `vouched:${vouch.id}`, kind: 'vouched', name: vouch.name, title });
  }
  for (const one of account.credentials) {
    if (credentialState(one, today) === 'checked') all.push({ key: `checked:${one.id}`, kind: 'checked', name: credentialName(one) });
  }
  // The basics were celebrated with "You are in".
  for (const part of parts) if (part !== 'basics') all.push({ key: `part:${part}`, kind: 'part', part });
  return all.filter((moment) => !seen.includes(moment.key));
}

/** What a screen reader says, since it can't see any of it. */
export function momentWords(moment: Moment, score: number): string {
  const now = `${score} of 100.`;
  if (moment.kind === 'standout') return `Your profile is a standout. ${now}`;
  if (moment.kind === 'strong') return `Your profile is strong. ${now}`;
  if (moment.kind === 'vouched') return `${moment.name} vouched for you.`;
  if (moment.kind === 'checked') return `${moment.name} is checked.`;
  return `${PART_WORDS[moment.part]} done. ${now}`;
}

const PART_WORDS: Record<Part, string> = { basics: 'Basics', experience: 'Experience', credentials: 'Credentials', strengths: 'Strengths' };
