import { router } from 'expo-router';
import { useState } from 'react';

import { EmptyResult, SubResult } from '@/components/sub-result';
import { Note } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { dayOf } from '@/lib/month';
import { viewOf } from '@/lib/school-view';
import { useSession } from '@/lib/session';

/** Their own card the way it looks in a school's search. It opens the full profile, as it will for a school. */
export default function WhatSchoolsSee() {
  const { account } = useSession();
  const [today] = useState(() => dayOf(new Date()));
  const sub = account && viewOf(account, today);
  if (!sub) return null;
  return (
    <Screen header={<PlainHeader title="What schools see" back="/home" />}>
      <Text type="lead" color="muted">
        This is you in search. Tap to open your profile.
      </Text>
      <SubResult
        sub={sub}
        today={today}
        onPress={() => router.push('/profile/full')}
      />
      <EmptyResult opacity={0.75} />
      <EmptyResult opacity={0.4} />
      <Note icon="search">Schools near you can find you now.</Note>
    </Screen>
  );
}
