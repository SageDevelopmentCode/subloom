import { useState } from 'react';

import { SchoolCard } from '@/components/profile/school-card';
import { Callout, Note } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { dayOf } from '@/lib/month';
import { partsDone, PARTS } from '@/lib/profile';
import { viewOf } from '@/lib/school-view';
import { useSession } from '@/lib/session';

/** What opens when a school taps someone in search. */
export default function FullProfile() {
  const { account } = useSession();
  const [today] = useState(() => dayOf(new Date()));
  const sub = account && viewOf(account, today);
  if (!sub) return null;
  return (
    <Screen header={<PlainHeader title="Full profile" back="/profile/view" />}>
      <SchoolCard sub={sub} today={today} />
      {partsDone(account).length < PARTS.length && <Callout icon="leaf">Everything you add to your profile fills this out.</Callout>}
      <Note icon="hidden">Your score is only for you. Your last name, ZIP code and the names of past places stay hidden until you connect.</Note>
    </Screen>
  );
}
