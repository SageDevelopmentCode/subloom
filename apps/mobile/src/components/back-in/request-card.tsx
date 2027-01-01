import { router } from 'expo-router';
import { useEffect } from 'react';

import { ProfileRow, RowGroup } from '@/components/profile/row';
import { isOpen, standingLine } from '@/lib/back-in';
import { look } from '@/lib/back-in-api';
import { useBackIn } from '@/lib/back-in-store';
import { report } from '@/lib/report';
import { useNow } from '@/lib/use-now';

/** For someone who is waiting to get back in and opens the app again. Nothing for everyone else. */
export function RequestCard({ label = 'Getting back in' }: { label?: string }) {
  const { standing } = useBackIn();
  const now = useNow();
  const open = isOpen(standing);
  useEffect(() => {
    if (open) look().catch((error) => report(error, 'looking where a request to get back in is'));
  }, [open]);
  if (!standing) return null;
  return (
    <RowGroup>
      <ProfileRow first name="back-in" icon={standing.state === 'done' ? 'check' : 'clock'} tint={standing.state === 'done' ? 4 : 0} label={label} note={standingLine(standing, now)} hint="Shows where your request is" onPress={() => router.push('/back-in/status')} />
    </RowGroup>
  );
}
