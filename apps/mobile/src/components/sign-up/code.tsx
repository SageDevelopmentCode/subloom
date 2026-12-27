import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { CodeEntry } from '@/components/code-entry';
import type { Side } from '@/lib/account';
import { land } from '@/lib/land';
import { landing } from '@/lib/next-route';
import { clearDraft, codeSent, waitingCode } from '@/lib/school-draft';
import { useSession } from '@/lib/session';

export function CodeQuestion({ side }: { side: Side }) {
  const { refresh } = useSession();
  const [waiting] = useState(waitingCode);
  if (!waiting) return <Redirect href={`/${side}/account/email`} />;

  async function open() {
    const account = await refresh();
    if (!account) throw new Error('No account after signing in');
    clearDraft('email');
    clearDraft('code');
    // They have been here before, so take them to where they left off.
    if (account.profile.role) return land(landing(account));
    router.replace(`/${side}/account/name`);
  }

  return (
    <CodeEntry
      email={waiting.email}
      sentAt={waiting.sentAt}
      label="Continue"
      onAccepted={open}
      onSentAgain={() => codeSent(waiting.email)}
      onChangeEmail={() => router.dismissTo(`/${side}/account/email`)}
    />
  );
}
