import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useDays } from '@/lib/days';
import { explainBriefly } from '@/lib/errors';
import type { MyReview } from '@/lib/reviews';
import { useSession } from '@/lib/session';

/** One review, once it is loaded. An alert can open it before that, or long after it is gone. */
export function ReviewGate({ id, children }: { id: string; children: (review: MyReview) => ReactNode }) {
  const { reviews, loadError, refresh } = useDays();
  const { account, loadError: noAccount, refresh: openAccount } = useSession();
  // Without a connection at the start, not even the account is there yet.
  const problem = account ? loadError : noAccount;
  const review = reviews?.find((one) => one.id === id);

  // An alert can be faster than the list, so look once more before saying it is gone.
  const missing = !!reviews && !review;
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    if (!missing || looked) return;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    void refresh().catch(() => {}).finally(() => setLooked(true));
  }, [missing, looked, refresh]);

  if (review) return children(review);
  const gone = missing && looked;
  return (
    <Screen header={<PlainHeader title={gone ? 'Not here anymore' : 'Opening'} back="/reviews" />}>
      {gone ? (
        <Text type="lead">This review is not here anymore.</Text>
      ) : problem && !reviews ? (
        <>
          <Problem>{explainBriefly(problem)}</Problem>
          {/* eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the problem above stays. */}
          <Button kind="secondary" label="Try again" onPress={() => void (account ? refresh : openAccount)().catch(() => {})} />
        </>
      ) : (
        <EmptyResult opacity={1} />
      )}
    </Screen>
  );
}
