import { useState } from 'react';

import { SubHero, SubPage } from '@/components/profile/sub-page';
import { Callout, Note } from '@/components/ui/notice';
import { Screen } from '@/components/ui/screen';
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
    <Screen hero={<SubHero name={sub.name} />} bar={{ title: sub.name, back: '/profile/view' }}>
      <SubPage sub={sub} today={today} />
      {partsDone(account).length < PARTS.length && <Callout icon="leaf">Everything you add to your profile fills this out.</Callout>}
      <Note icon="hidden">Schools see where you worked after you say yes to them, but never the name of a family. Your last name and number open once you join their bench. Your ZIP code and score never do.</Note>
    </Screen>
  );
}
