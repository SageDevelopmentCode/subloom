import type { Match } from '@/lib/match';
import { firstName } from '@/lib/sub-options';
import { dayWords } from '@/lib/when';

/** One message, as `private.read_messages` sends it. */
export type Message = { id: string; place: number; mine: boolean; body: string; at: string };

/** One that is not on the server yet. */
export type Unsent = { id: string; body: string; at: string; state: 'sending' | 'failed' };

export const BODY_MAX = 1000;

/** The database has the same rule in `private.send_message`. Nobody needs one in a chat, and it can't be taken back. */
export function hasSsn(words: string): boolean {
  return /(^|\D)\d{3}[- ]\d{2}[- ]\d{4}(\D|$)/.test(words);
}

/** Puts two pages together, each message once and the oldest first. */
export function join(before: readonly Message[], more: readonly Message[]): Message[] {
  const all = new Map([...before, ...more].map((one) => [one.id, one]));
  return [...all.values()].sort((a, b) => a.place - b.place);
}

export type Line =
  | { kind: 'day'; key: string; label: string }
  | {
      kind: 'message';
      key: string;
      body: string;
      mine: boolean;
      at: string;
      /** Same person, minutes apart. Those sit together, and only the last one has a tail. */
      last: boolean;
      state: 'sending' | 'failed' | 'sent' | null;
    };

const TOGETHER = 5 * 60 * 1000;

/** Everything in the chat with the newest first, the way the list draws it. Only the last message of your own says "Sent". */
export function linesOf(messages: readonly Message[], unsent: readonly Unsent[], now: number): Line[] {
  const there = new Set(messages.map(({ id }) => id));
  const all = [
    ...messages.map(({ id, body, mine, at }) => ({ id, body, mine, at, state: null as Unsent['state'] | null })),
    // The answer can get lost after the message arrived.
    ...unsent.filter(({ id }) => !there.has(id)).map((one) => ({ ...one, mine: true })),
  ];
  const newestMine = all.findLastIndex(({ mine }) => mine);
  const lines: Line[] = [];
  all.forEach((one, i) => {
    const label = dayWords(new Date(one.at), now);
    const before = all[i - 1];
    if (!before || dayWords(new Date(before.at), now) !== label) lines.push({ kind: 'day', key: `day:${one.id}`, label });
    const after = all[i + 1];
    lines.push({
      kind: 'message',
      key: one.id,
      body: one.body,
      mine: one.mine,
      at: one.at,
      last: !after || after.mine !== one.mine || Date.parse(after.at) - Date.parse(one.at) > TOGETHER || dayWords(new Date(after.at), now) !== label,
      // Nobody has written back, so it is worth knowing that it arrived.
      state: one.state ?? (i === newestMine && i === all.length - 1 ? 'sent' : null),
    });
  });
  return lines.reverse();
}

/** The last thing said, for the list of chats. */
export function lastWords({ last, sub, school }: Match): string | null {
  if (!last) return null;
  const from = last.mine ? 'You' : sub ? firstName(sub.name) : (school?.person.split(' ')[0] ?? 'They');
  return `${from}: ${last.body.replace(/\s+/g, ' ')}`;
}

// What a button can write for someone. They still see it and send it themselves.

/** The company that runs the check asks the school for these. */
export function askForCheck(sub: string): string {
  return `Hi ${firstName(sub)}! For the background check, the company needs your full legal name and email. Could you send me both?`;
}

export function answerForCheck(fullName: string | null, email: string | null): string {
  return `For the background check: ${[fullName, email].filter(Boolean).join(', ')}`;
}
