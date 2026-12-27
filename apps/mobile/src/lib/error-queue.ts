import { describe, isExpected } from '@/lib/errors';

/** What the database is told about one error. */
export type Report = { place: string; message: string; code?: string; typed_email?: string };
type Saved = { id: string; userId: string | null; report: Report };

type Phone = {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  /** Who is signed in right now. */
  userId: () => Promise<string | null>;
  /** Hands over one report. `later` keeps it for another try. */
  send: (report: Report) => Promise<'done' | 'later'>;
};

const KEY = 'error-reports';
const MOST = 20;

/**
 * Keeps each report on the phone until it has arrived, so a crash or a lost connection doesn't lose
 * it. No imports that need a phone, so the tests can load it.
 */
export function createErrorQueue({ storage, userId, send }: Phone) {
  // The same error often passes through more than one `catch` on its way up.
  const reported = new WeakSet<object>();
  let sending: Promise<void> | null = null;
  let count = 0;

  const read = (): Saved[] => {
    try {
      const saved = JSON.parse(storage.getItem(KEY) ?? '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  };
  const write = (all: Saved[]) => storage.setItem(KEY, JSON.stringify(all.slice(-MOST)));

  async function sendAll() {
    const current = await userId();
    for (const { id, userId: owner, report } of read()) {
      // The database takes the person from the session, so this waits until they are back.
      if (owner && owner !== current) continue;
      if ((await send(report)) === 'later') return;
      write(read().filter((other) => other.id !== id));
    }
  }

  return {
    /** Saves a report. False when there is nothing to tell the team. */
    add(error: unknown, place: string, extra: { typedEmail?: string; userId?: string | null } = {}): boolean {
      if (isExpected(error)) return false;
      if (typeof error === 'object' && error !== null) {
        if (reported.has(error)) return false;
        reported.add(error);
      }
      const report: Report = { place, ...describe(error), typed_email: extra.typedEmail?.trim() || undefined };
      write([...read(), { id: `${Date.now()}-${count++}`, userId: extra.userId ?? null, report }]);
      return true;
    },
    /** Sends everything that is waiting, one at a time. */
    async flush(): Promise<void> {
      // Something added while this runs is not in its list, so go round once more after it.
      while (sending) await sending;
      sending = sendAll().finally(() => {
        sending = null;
      });
      return sending;
    },
  };
}
