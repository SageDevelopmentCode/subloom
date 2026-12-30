import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { signUpOf } from '@/lib/account';
import { useDays, useDaysNow } from '@/lib/days';
import { onDaysChanged } from '@/lib/days-live';
import { payToDo, type Pay } from '@/lib/pay';
import { fetchPay } from '@/lib/pay-api';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { useAction } from '@/lib/use-action';

type PaysState = {
  /** Null until it is loaded. */
  pay: Pay | null;
  school: boolean;
  /** Why it could not be loaded. What was there before stays. */
  loadError: unknown;
  /** Reads it again. Throws when that fails. */
  refresh: () => Promise<void>;
};

const PaysContext = createContext<PaysState | null>(null);

export function usePays() {
  const value = use(PaysContext);
  if (!value) throw new Error('usePays must be used inside <PaysProvider>');
  return value;
}

/** What is owed and what was paid, for either side. It works like `DaysProvider`, and hears about news the same way. */
export function PaysProvider({ children }: PropsWithChildren) {
  const { account } = useSession();
  const who = signUpOf(account)?.status === 'approved' ? account!.profile.id : null;
  const school = account?.profile.role === 'school';
  const [loaded, setLoaded] = useState<{ who: string; pay: Pay } | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  // A slow answer must not put back what a newer one already changed.
  const newest = useRef(0);

  const refresh = useCallback(async () => {
    if (!who) return;
    const turn = ++newest.current;
    try {
      const pay = await fetchPay();
      if (turn !== newest.current) return;
      setLoaded({ who, pay });
      setLoadError(null);
    } catch (error) {
      report(error, 'loading pay');
      if (turn === newest.current) setLoadError(error);
      throw error;
    }
  }, [who]);

  useEffect(() => {
    if (!who) return;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the screens show it.
    const quietly = () => void refresh().catch(() => {});
    let timer = setTimeout(quietly);
    const stop = onDaysChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(quietly, 160);
    });
    const listener = AppState.addEventListener('change', (state) => state === 'active' && quietly());
    return () => {
      clearTimeout(timer);
      stop();
      listener.remove();
    };
  }, [who, refresh]);

  const value = useMemo<PaysState>(() => ({ pay: who && loaded?.who === who ? loaded.pay : null, school, loadError, refresh }), [who, loaded, school, loadError, refresh]);
  return <PaysContext value={value}>{children}</PaysContext>;
}

/** Changes something about pay. The hours of a day can change with it. */
export function usePayAction() {
  const { refresh } = usePays();
  const { refresh: refreshDays } = useDays();
  return useAction(() => Promise.all([refresh(), refreshDays()]));
}

export function usePayToDo(): number {
  const { pay, school } = usePays();
  const now = useDaysNow(30_000);
  return pay ? payToDo(pay, school, now) : 0;
}
