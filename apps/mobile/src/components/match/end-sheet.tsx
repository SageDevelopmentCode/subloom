import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { otherName, type Match } from '@/lib/match';
import { endMatch } from '@/lib/match-api';
import { firstName } from '@/lib/sub-options';
import { useMatchAction } from '@/lib/use-match-action';

type EndSheetProps = {
  match: Match;
  open: boolean;
  onClose: () => void;
  /** Goes on as before. */
  onKeep: () => void;
  /** Once it is over, before the sheet closes. */
  onEnded?: () => void;
};

/** Stopping is allowed at any time, for both. It says what that does before it happens. */
export function EndSheet({ match, open, onClose, onKeep, onEnded }: EndSheetProps) {
  const { doing, problem, run } = useMatchAction();
  const bench = match.status === 'bench';
  const name = match.sub ? firstName(match.sub.name) : otherName(match);

  async function end() {
    if (!(await run('end', 'ending a chat', () => endMatch(match.id)))) return;
    onEnded?.();
    onClose();
  }

  return (
    <Sheet open={open} title={bench ? (match.sub ? `Take ${name} off your bench?` : 'Leave this bench?') : 'End this chat?'} onClose={onClose}>
      <Text type="lead">
        {bench
          ? `${name} will see it. You both stop seeing each other's last name and number.`
          : `${name} will see that you stopped, and nobody can write here anymore.${match.school ? ' It never hurts your profile.' : ''}`}
      </Text>
      {problem && <Problem>{problem}</Problem>}
      <Button label={bench ? (match.sub ? 'Take off my bench' : 'Leave this bench') : 'End the chat'} busyLabel="One moment" busy={doing === 'end'} onPress={end} />
      <Button kind="secondary" label={bench ? (match.sub ? `Keep ${name}` : 'Stay') : 'Keep chatting'} onPress={onKeep} />
    </Sheet>
  );
}
