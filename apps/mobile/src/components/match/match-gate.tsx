import type { ReactNode } from 'react';

import { EmptyResult } from '@/components/sub-result';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { explainBriefly } from '@/lib/errors';
import type { Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';

/** One match by its id, once it is loaded. A screen can be opened before that, from an email or a reload. */
export function MatchGate({ id, children }: { id: string; children: (match: Match) => ReactNode }) {
  const { matches, loadError, refresh } = useMatches();
  const match = matches?.find((one) => one.id === id);
  if (match) return children(match);
  return (
    <Screen header={<PlainHeader title={matches ? 'Not here anymore' : 'Opening'} back="/chat" />}>
      {matches ? (
        <Text type="lead">This invite is over.</Text>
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
