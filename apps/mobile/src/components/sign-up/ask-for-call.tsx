import { AccessibilityInfo } from 'react-native';

import { Button } from '@/components/ui/button';
import { Note, Problem } from '@/components/ui/notice';
import { haptics } from '@/lib/haptics';
import { endOfPhone } from '@/lib/safety';
import { askTeam } from '@/lib/safety-api';
import { useAction } from '@/lib/use-action';
import { useAsks } from '@/lib/use-asks';

/** For someone who would rather talk to a person. One tap, and it says that we have it. */
export function AskForCall({ phone }: { phone: string | null }) {
  const { asks, refresh } = useAsks();
  const { doing, problem, run } = useAction(refresh);
  const end = endOfPhone(phone);
  if (asks?.some(({ kind }) => kind === 'call')) return <Note icon="phone">{end ? `We call you at the number ending in ${end}` : 'We call you'}</Note>;
  async function ring() {
    if (!(await run('call', 'asking for a call', () => askTeam('call')))) return;
    haptics.press();
    AccessibilityInfo.announceForAccessibility('We will call you.');
  }
  return (
    <>
      {problem && <Problem>{problem}</Problem>}
      <Button kind="secondary" label="Ask us to call" busyLabel="Telling them" busy={doing === 'call'} onPress={ring} />
    </>
  );
}
