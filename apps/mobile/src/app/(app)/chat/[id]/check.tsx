import { useLocalSearchParams } from 'expo-router';

import { SchoolCheck } from '@/components/match/school-check';
import { SubCheck } from '@/components/match/sub-check';
import { MatchGate } from '@/components/match/match-gate';

/** The background check, for whoever is looking. */
export default function CheckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MatchGate id={id}>{(match) => (match.sub ? <SchoolCheck match={match} /> : <SubCheck match={match} />)}</MatchGate>;
}
