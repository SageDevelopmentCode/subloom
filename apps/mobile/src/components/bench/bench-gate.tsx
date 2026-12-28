import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';

import { MatchGate } from '@/components/match/match-gate';
import { onBench } from '@/lib/bench';
import type { Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';

/** Someone on the bench by their id, and their place on it, which decides their flower. Once they are off it, this goes back to the bench. */
export function BenchGate({ id, children }: { id: string; children: (match: Match, place: number) => ReactNode }) {
  const { matches } = useMatches();
  const place = onBench(matches ?? []).findIndex((one) => one.id === id);
  return <MatchGate id={id}>{(match) => (match.sub && place >= 0 ? children(match, place) : <GoHome />)}</MatchGate>;
}

function GoHome() {
  useEffect(() => router.dismissTo('/home'), []);
  return null;
}
