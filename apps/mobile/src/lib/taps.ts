import 'expo-sqlite/localStorage/install';

import { clockIn, clockOut, leaveEarly } from '@/lib/days-api';
import { isOffline } from '@/lib/errors';
import { withTap, type Tap } from '@/lib/on-shift';

/** Clock-ins, clock-outs and leaving early, when they have not arrived yet. They are gone from the phone as soon as they have. */
const keyOf = (userId: string) => `taps:${userId}`;

export function savedTaps(userId: string): Tap[] {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(keyOf(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((tap) => typeof tap?.shift === 'string') : [];
    // eslint-disable-next-line no-restricted-syntax -- A damaged list can't be read, and they can still fix their times by hand.
  } catch {
    return [];
  }
}

function write(userId: string, taps: readonly Tap[]) {
  if (taps.length === 0) globalThis.localStorage?.removeItem(keyOf(userId));
  else globalThis.localStorage?.setItem(keyOf(userId), JSON.stringify(taps));
}

export function keepTap(userId: string, tap: Tap): Tap[] {
  const all = withTap(savedTaps(userId), tap);
  write(userId, all);
  return all;
}

let sending: Promise<void> | null = null;

/** Sends what is waiting, in order. Without a connection it stays. Throws when the server said no, and then lets go of it. */
export async function sendTaps(userId: string): Promise<void> {
  // Two at once would send the same tap twice. That is harmless, but the second would report it too.
  // eslint-disable-next-line no-restricted-syntax -- Whoever started it hears about it.
  while (sending) await sending.catch(() => {});
  sending = sendAll(userId).finally(() => {
    sending = null;
  });
  return sending;
}

async function sendAll(userId: string) {
  let refused: unknown = null;
  for (const tap of savedTaps(userId)) {
    const change = (how: (one: Tap) => Tap | null) =>
      write(
        userId,
        savedTaps(userId).flatMap((one) => (one.shift === tap.shift ? (how(one) ?? []) : one))
      );
    const step = async (work: () => Promise<void>, sent: (one: Tap) => Tap | null) => {
      try {
        await work();
        // eslint-disable-next-line no-restricted-syntax -- A refusal is thrown at the end. The rest stays for the next try.
      } catch (error) {
        if (isOffline(error) || !(error as { hint?: string }).hint) throw error;
        refused ??= error;
      }
      change(sent);
    };
    if (tap.in_at) await step(() => clockIn(tap.shift, tap.in_at!), ({ in_at: _, ...rest }) => (rest.leave || rest.out ? rest : null));
    // They can change how long they stay while this one is on its way. Then the new one is sent next.
    if (tap.leave) await step(() => leaveEarly(tap.shift, tap.leave!), ({ leave, ...rest }) => (leave && leave.at !== tap.leave!.at ? { ...rest, leave } : rest.in_at || rest.out ? rest : null));
    if (tap.out) await step(() => clockOut(tap.shift, tap.out!), () => null);
  }
  if (refused) throw refused;
}
