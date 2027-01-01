import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import type { CodeWay } from '@/lib/use-email-code';

// Changing the email in Settings: a code to the one they have now, then a code to the new one.

/** The server knows which email that is. */
export const CURRENT: CodeWay = {
  send: () => callFunction('lost-email', { do: 'swap-start' }),
  check: async (_email, code) => (await callFunction<{ said: string }>('lost-email', { do: 'swap-prove', code })).said === 'right',
};

let ended: 'changed' | 'changing' | 'has_account' = 'changed';
export const howItEnded = () => ended;

export const NEXT: CodeWay = {
  send: (email) => callFunction('lost-email', { do: 'swap-to', email }),
  async check(_email, code) {
    const { said, next } = await callFunction<{ said: string; next?: typeof ended }>('lost-email', { do: 'swap-finish', code });
    if (said !== 'right') return false;
    ended = next ?? 'changing';
    return true;
  },
};

/** This phone stays signed in, and only has to hear the new email. */
export async function readNewEmail() {
  const { error } = await supabase.auth.refreshSession();
  if (error) throw error;
}
