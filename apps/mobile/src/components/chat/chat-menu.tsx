import { router } from 'expo-router';
import { useState } from 'react';

import { EndSheet } from '@/components/match/end-sheet';
import { InviteFacts } from '@/components/match/invite-facts';
import { Sheet, SheetOptions } from '@/components/ui/sheet';
import { isOpen, otherName, type Match } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import { openReport } from '@/lib/safety';
import { firstName } from '@/lib/sub-options';

type ChatMenuProps = { match: Match; open: boolean; onClose: () => void };

/** What was agreed, and the ways out: someone can always stop, or tell us about the other side. */
export function ChatMenu({ match, open, onClose }: ChatMenuProps) {
  const [ending, setEnding] = useState(false);
  const name = match.sub ? firstName(match.sub.name) : otherName(match);
  const bench = match.status === 'bench';
  const { reports } = useMatches();
  const told = openReport(reports, match.id);
  const params = { id: match.id };

  function close() {
    onClose();
    setEnding(false);
  }
  function go(to: () => void) {
    close();
    to();
  }

  if (ending) return <EndSheet match={match} open={open} onClose={close} onKeep={() => setEnding(false)} />;
  return (
    <Sheet open={open} title={otherName(match)} onClose={close}>
      <InviteFacts match={match} />
      <SheetOptions
        options={[
          ...(match.sub && isOpen(match)
            ? [{ label: `See ${name}'s profile`, icon: 'person' as const, onPress: () => go(() => router.push({ pathname: '/find/sub/[id]', params: { id: match.sub!.id } })) }]
            : []),
          ...(told ? [{ label: 'See my report', icon: 'shield' as const, onPress: () => go(() => router.push({ pathname: '/reported/[id]', params: { id: told.id } })) }] : []),
          { label: 'Report a safety concern', icon: 'flag', onPress: () => go(() => router.push({ pathname: '/chat/[id]/report', params })) },
          ...(isOpen(match)
            ? [{ label: bench ? (match.sub ? `Take ${name} off my bench` : 'Leave this bench') : 'End this chat', icon: 'close' as const, onPress: () => setEnding(true) }]
            : []),
        ]}
      />
    </Sheet>
  );
}
