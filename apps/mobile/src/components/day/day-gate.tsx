import { useEffect, useState, type ReactNode } from 'react';

import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDays } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import { useSession } from '@/lib/session';
import { savedTaps } from '@/lib/taps';

/** One day or request, once it is loaded. An alert can open it before that, or long after it is gone. */
export function DayGate<T extends { id: string }>({ list, id, children }: { list: readonly T[] | null; id: string; children: (one: T) => ReactNode }) {
  const days = useDays();
  const { session, account, loadError: noAccount, refresh: openAccount } = useSession();
  // Without a connection at the start, not even the account is there yet.
  const loadError = account ? days.loadError : noAccount;
  const refresh = account ? days.refresh : openAccount;
  const saved = session && savedTaps(session.user.id).some(({ shift }) => shift === id);
  const one = list?.find((other) => other.id === id);

  // An alert can be faster than the list, so look once more before saying it is gone.
  const missing = !!list && !one;
  const look = days.refresh;
  const [looked, setLooked] = useState<string | null>(null);
  useEffect(() => {
    if (!missing || looked === id) return;
    let current = true;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    void look().catch(() => {}).finally(() => current && setLooked(id));
    return () => {
      current = false;
    };
  }, [missing, looked, id, look]);
  const gone = missing && looked === id;

  if (one) return children(one);
  return (
    <Screen header={<PlainHeader title={gone ? 'Not here anymore' : 'Opening'} back="/days" />}>
      {gone ? (
        <Text type="lead">This day is over, or it was for someone else.</Text>
      ) : loadError && !list ? (
        <>
          <Problem>{explainBriefly(loadError)}</Problem>
          {saved && <Note icon="clock">Your time is saved on this phone. We send it once you are online.</Note>}
          {/* eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the problem above stays. */}
          <Button kind="secondary" label="Try again" onPress={() => void refresh().catch(() => {})} />
        </>
      ) : (
        <EmptyResult opacity={1} />
      )}
    </Screen>
  );
}
