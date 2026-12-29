import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { CodeEntry } from '@/components/code-entry';
import type { Side } from '@/lib/account';
import { loadInviters } from '@/lib/inviters';
import { land } from '@/lib/land';
import { landing } from '@/lib/next-route';
import { report } from '@/lib/report';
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
    router.replace((await isInvited(account.profile.id)) ? '/sub/invited' : `/${side}/account/name`);
  }

  /** A school may have asked them by email. Not knowing that is no reason to hold up the sign-up. */
  async function isInvited(userId: string): Promise<boolean> {
    if (side !== 'sub') return false;
    try {
      return (await loadInviters(userId)).length > 0;
    } catch (error) {
      report(error, 'looking for schools that invited them');
      return false;
    }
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
