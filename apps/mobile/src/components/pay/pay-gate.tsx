import { useEffect, useState, type ReactNode } from 'react';

import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { explainBriefly } from '@/lib/errors';
import type { Pay } from '@/lib/pay';
import { usePays } from '@/lib/pays';
import { useSession } from '@/lib/session';

type PayGateProps<T> = {
  /** What this page is about. Undefined when it is not there. */
  find: (pay: Pay) => T | undefined;
  children: (one: T, pay: Pay) => ReactNode;
};

/** One payment or day, once pay is loaded. An alert can open it before that, or long after it changed. */
export function PayGate<T>({ find, children }: PayGateProps<T>) {
  const { pay, loadError: payError, refresh: again } = usePays();
  const { account, loadError: noAccount, refresh: openAccount } = useSession();
  const loadError = account ? payError : noAccount;
  const refresh = account ? again : openAccount;
  const one = pay ? find(pay) : undefined;

  // An alert can be faster than the list, so look once more before saying it is gone.
  const missing = !!pay && one === undefined;
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    if (!missing || looked) return;
    let current = true;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    void again().catch(() => {}).finally(() => current && setLooked(true));
    return () => {
      current = false;
    };
  }, [missing, looked, again]);

  if (pay && one !== undefined) return children(one, pay);
  const gone = missing && looked;
  return (
    <Screen header={<PlainHeader title={gone ? 'This changed' : 'Opening'} back="/pay" />}>
      {gone ? (
        <Text type="lead">Nothing to do here anymore. Pay shows how it stands.</Text>
      ) : loadError && !pay ? (
        <>
          <Problem>{explainBriefly(loadError)}</Problem>
          {/* eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the problem above stays. */}
          <Button kind="secondary" label="Try again" onPress={() => void refresh().catch(() => {})} />
        </>
      ) : (
        <EmptyResult opacity={1} />
      )}
    </Screen>
  );
}
