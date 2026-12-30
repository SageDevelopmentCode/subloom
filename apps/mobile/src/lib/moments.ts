import type { Account } from '@/lib/account';
import { dayOf } from '@/lib/month';
import { partsDone, scoreOf, type Part } from '@/lib/profile';
import { credentialName, credentialState } from '@/lib/profile-options';
import { inLine } from '@/lib/sub-options';
import { and } from '@/lib/week';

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

/** One line of good news, and where to read more. `key` changes when there is more to say. */
export type News = {
  key: string;
  kind: 'vouched' | 'checked' | 'invite' | 'request' | 'yes' | 'nobody';
  title: string;
  line: string;
  href: '/profile/experience' | '/profile/credentials' | '/bench/progress' | `/chat/${string}` | `/find/sub/${string}` | `/day/${string}` | `/pay/${'got' | 'problem'}/${string}` | '/pay/mark' | `/pay/mark?${string}`;
};

/** The good news as two lines at most, however much there is: who vouched, and what the team checked. */
export function newsOf(moments: readonly Moment[]): News[] {
  const vouched = moments.filter((moment) => moment.kind === 'vouched');
  const checked = moments.filter((moment) => moment.kind === 'checked');
  const keyOf = (list: readonly Moment[]) => list.map((moment) => moment.key).join();
  const news: News[] = [];
  if (vouched.length > 0) {
    // One person can vouch for more than one job.
    const people = [...new Set(vouched.map((moment) => moment.name))];
    news.push({
      key: keyOf(vouched),
      kind: 'vouched',
      title: people.length === 1 ? `${people[0]} vouched for you` : `${people.length} people vouched for you`,
      line: people.length === 1 ? inLine(vouched.map((moment) => moment.title)) : and(people)!,
      href: '/profile/experience',
    });
  }
  if (checked.length > 0) {
    const names = checked.map((moment) => moment.name);
    news.push({
      key: keyOf(checked),
      kind: 'checked',
      title: names.length === 1 ? `${names[0]} is checked` : `${names.length} credentials are checked`,
      line: names.length === 1 ? 'It has a green check now' : inLine(names),
      href: '/profile/credentials',
    });
  }
  return news;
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
