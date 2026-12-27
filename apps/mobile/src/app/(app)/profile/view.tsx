import { useState } from 'react';

import { SchoolCard } from '@/components/profile/school-card';
import { Callout, Note } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { dayOf } from '@/lib/month';
import { partsDone, PARTS } from '@/lib/profile';
import { useSession } from '@/lib/session';

export default function WhatSchoolsSee() {
  const { account } = useSession();
  const [today] = useState(() => dayOf(new Date()));
  if (!account) return null;
  return (
    <Screen header={<PlainHeader title="What schools see" back="/home" />}>
      <SchoolCard account={account} today={today} />
      {partsDone(account).length < PARTS.length && <Callout icon="leaf">Everything you add to your profile fills this out.</Callout>}
      <Note icon="hidden">Your last name, ZIP code and the names of past places stay hidden until you connect.</Note>
      <Note icon="search">Schools can find you once search opens.</Note>
    </Screen>
  );
}
