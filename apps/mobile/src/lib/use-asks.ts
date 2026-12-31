import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { report } from '@/lib/report';
import type { TeamAsk } from '@/lib/safety';
import { fetchAsks } from '@/lib/safety-api';

/** What they asked our team that is still open. Null until it is loaded. Read again each time the screen is in front. */
export function useAsks() {
  const [asks, setAsks] = useState<TeamAsk[] | null>(null);
  const refresh = useCallback(async () => setAsks(await fetchAsks()), []);
  useFocusEffect(
    useCallback(() => {
      refresh().catch((error) => report(error, 'loading what they asked'));
    }, [refresh])
  );
  return { asks, refresh };
}
