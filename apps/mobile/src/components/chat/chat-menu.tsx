import { router } from 'expo-router';
import { useState } from 'react';

import { InviteFacts } from '@/components/match/invite-facts';
import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Sheet, SheetOptions } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { isOpen, otherName, type Match } from '@/lib/match';
import { endMatch } from '@/lib/match-api';
import { firstName } from '@/lib/sub-options';
import { useMatchAction } from '@/lib/use-match-action';

type ChatMenuProps = { match: Match; open: boolean; onClose: () => void };

/** What was agreed, and the ways out: someone can always stop, or tell us about the other side. */
export function ChatMenu({ match, open, onClose }: ChatMenuProps) {
  const { doing, problem, run } = useMatchAction();
  const [ending, setEnding] = useState(false);
  const name = match.sub ? firstName(match.sub.name) : otherName(match);
  const bench = match.status === 'bench';
  const params = { id: match.id };

  function close() {
    onClose();
    setEnding(false);
  }
  function go(to: () => void) {
    close();
    to();
  }
  async function end() {
    if (await run('end', 'ending a chat', () => endMatch(match.id))) close();
  }

  if (ending) {
    return (
      <Sheet open={open} title={bench ? (match.sub ? `Take ${name} off your bench?` : 'Leave this bench?') : 'End this chat?'} onClose={close}>
        <Text type="lead">
          {bench
            ? `${name} will see it. You both stop seeing each other's last name and number.`
            : `${name} will see that you stopped, and nobody can write here anymore.${match.school ? ' It never hurts your profile.' : ''}`}
        </Text>
        {problem && <Problem>{problem}</Problem>}
        <Button label={bench ? (match.sub ? 'Take off my bench' : 'Leave this bench') : 'End the chat'} busyLabel="One moment" busy={doing === 'end'} onPress={end} />
        <Button kind="secondary" label={bench ? (match.sub ? `Keep ${name}` : 'Stay') : 'Keep chatting'} onPress={() => setEnding(false)} />
      </Sheet>
    );
  }
  return (
    <Sheet open={open} title={otherName(match)} onClose={close}>
      <InviteFacts match={match} />
      <SheetOptions
        options={[
          ...(match.sub && isOpen(match)
            ? [{ label: `See ${name}'s profile`, icon: 'person' as const, onPress: () => go(() => router.push({ pathname: '/find/sub/[id]', params: { id: match.sub!.id } })) }]
            : []),
          { label: 'Report a problem', icon: 'flag', onPress: () => go(() => router.push({ pathname: '/chat/[id]/report', params })) },
          ...(isOpen(match)
            ? [{ label: bench ? (match.sub ? `Take ${name} off my bench` : 'Leave this bench') : 'End this chat', icon: 'close' as const, onPress: () => setEnding(true) }]
            : []),
        ]}
      />
    </Sheet>
  );
}
