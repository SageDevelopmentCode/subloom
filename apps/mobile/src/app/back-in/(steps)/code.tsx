import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { CodeEntry } from '@/components/code-entry';
import { stepsLeft } from '@/lib/back-in';
import { afterProof, NEW_EMAIL } from '@/lib/back-in-api';
import { backIn, useBackIn } from '@/lib/back-in-store';

export default function NewEmailCode() {
  const { newEmail } = useBackIn();
  const [code] = useState(() => backIn().code);
  if (!code) return <Redirect href="/back-in/new" />;

  async function goOn() {
    switch (afterProof()) {
      case 'has_account':
        return router.dismissTo({ pathname: '/back-in/new', params: { taken: newEmail.trim() } });
      case 'too_many':
        throw Object.assign(new Error('Too many requests'), { hint: 'too_many_asks' });
      case 'open':
        router.dismissTo('/sign-in');
        return router.push('/back-in/status');
      default:
        // The code has done its work, so Back goes to the email.
        router.replace(stepsLeft(backIn())[0]);
    }
  }

  return (
    <CodeEntry
      email={newEmail.trim()}
      sentAt={code.at}
      label="Continue"
      way={NEW_EMAIL}
      onAccepted={goOn}
      onChangeEmail={() => router.dismissTo('/back-in/new')}
    />
  );
}
