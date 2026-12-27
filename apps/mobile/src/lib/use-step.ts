import { useNavigation } from 'expo-router';
import { useRef, useState } from 'react';

import type { Account } from '@/lib/account';
import { explain } from '@/lib/errors';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';

/** Saving during sign-up: one save at a time, and a message when it fails. */
export function useStep() {
  const { account, refresh } = useSession();
  const navigation = useNavigation();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  /**
   * Runs `work`, reads the account again, then hands the fresh one to `then`. True when it worked.
   * `work` can return false to stop, when the screen already shows why.
   */
  async function save(work: (account: Account) => Promise<void | false>, then?: (account: Account) => void) {
    // A second quick press comes before `saving` shows, or while the next screen is sliding in.
    if (busy.current || !navigation.isFocused()) return false;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const current = account ?? (await refresh());
      if (!current) throw new Error('Signed out');
      if ((await work(current)) === false) return false;
      const latest = await refresh();
      if (latest) then?.(latest);
      return true;
    } catch (error) {
      report(error, 'saving an answer');
      setProblem(explain(error));
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { account, saving, problem, setProblem, save };
}
