import { useEffect, useState, type ReactNode } from 'react';

import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { explainBriefly } from '@/lib/errors';
import { useMatches } from '@/lib/matches';
import type { Report } from '@/lib/safety';

/** One report, once it is loaded. An alert can open it before that, or long after it was closed. */
export function ReportGate({ id, children }: { id: string; children: (one: Report) => ReactNode }) {
  const { matches, reports, loadError, refresh } = useMatches();
  const one = reports.find((other) => other.id === id);
  // An alert can be faster than the list, so look once more before saying it is gone.
  const missing = !!matches && !one;
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    if (!missing || looked) return;
    let current = true;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    void refresh().catch(() => {}).finally(() => current && setLooked(true));
    return () => {
      current = false;
    };
  }, [missing, looked, refresh]);

  if (one) return children(one);
  const gone = missing && looked && !loadError;
  return (
    <Screen header={<PlainHeader title={gone ? 'This is closed' : 'Opening'} back="/home" />}>
      {gone ? (
        <Text type="lead">This report was closed more than 30 days ago. You can always send a new one.</Text>
      ) : loadError ? (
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
