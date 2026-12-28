import { useRef, useState } from 'react';

import { explainBriefly } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';

/** Does one thing to a match at a time, reads it again, and says what went wrong. `place` works as in `report`. */
export function useMatchAction() {
  const { refresh } = useMatches();
  const [doing, setDoing] = useState<string | null>(null);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** True when it worked. */
  async function run(name: string, place: string, work: () => Promise<void>): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setDoing(name);
    setProblem(null);
    try {
      await work();
      // The server has it now, so a list that could not be read again is not a failure.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      await refresh().catch(() => {});
      return true;
    } catch (error) {
      report(error, place);
      haptics.error();
      setProblem(explainBriefly(error));
      // It may have changed on the other side. Show what is true now.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      refresh().catch(() => {});
      return false;
    } finally {
      busy.current = false;
      setDoing(null);
    }
  }

  return { doing, problem, run };
}
