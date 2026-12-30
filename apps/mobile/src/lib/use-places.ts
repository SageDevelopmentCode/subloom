import { onBench } from '@/lib/bench';
import { useMatches } from '@/lib/matches';

/** The place of a sub on the bench, which decides their flower. Someone who left gets the first one. */
export function usePlaces(): (matchId: string | null) => number {
  const { matches } = useMatches();
  const bench = onBench(matches ?? []);
  return (matchId) => Math.max(bench.findIndex(({ id }) => id === matchId), 0);
}
