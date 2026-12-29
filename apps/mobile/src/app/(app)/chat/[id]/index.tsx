import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef } from 'react';

import { ChatRoom } from '@/components/chat/chat-room';
import { MatchGate } from '@/components/match/match-gate';
import { SchoolMatch } from '@/components/match/school-match';
import { SubMatch } from '@/components/match/sub-match';
import { hasChat } from '@/lib/match';
import { benchIsNew, yesIsNew, yesKey } from '@/lib/match-moments';
import { useMatches } from '@/lib/matches';
import { seenMoments } from '@/lib/moments-seen';
import { useSession } from '@/lib/session';

/** One school and one sub: an invite to answer, and the chat that opens with a yes. */
export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account } = useSession();
  const { matches, see } = useMatches();
  const match = matches?.find((one) => one.id === id);

  // Opening it is what takes the dot away, not only having it on the list. What arrives while it is open is seen too.
  useFocusEffect(
    useCallback(() => {
      if (match) see(match);
    }, [match, see])
  );

  // They made it, maybe while this chat was open. That gets its own screen once, and comes back here.
  const userId = account?.profile.id ?? '';
  const joined = match?.status === 'bench' ? match : null;
  // The list can be read again while that screen is still sliding in.
  const shown = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!joined || shown.current === joined.id || !benchIsNew(joined, seenMoments(userId), Date.now())) return;
      shown.current = joined.id;
      router.push({ pathname: '/chat/[id]/bench', params: { id: joined.id } });
    }, [joined, userId])
  );

  // The same for a school that said yes to them.
  useFocusEffect(
    useCallback(() => {
      if (!match || shown.current === yesKey(match.id) || !yesIsNew(match, seenMoments(userId), Date.now())) return;
      shown.current = yesKey(match.id);
      router.push({ pathname: '/chat/[id]/yes', params: { id: match.id } });
    }, [match, userId])
  );

  return (
    <MatchGate id={id}>
      {(match) => {
        if (hasChat(match)) return <ChatRoom key={match.id} match={match} userId={userId} />;
        return match.school ? <SubMatch match={match} school={match.school} /> : <SchoolMatch match={match} />;
      }}
    </MatchGate>
  );
}
