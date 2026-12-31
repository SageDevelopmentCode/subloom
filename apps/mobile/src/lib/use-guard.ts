import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { land } from '@/lib/land';
import { seenMoments } from '@/lib/moments-seen';
import { landing } from '@/lib/next-route';
import { report } from '@/lib/report';
import { backIsNew, mayOpen, pauseOf } from '@/lib/safety';
import { useSession } from '@/lib/session';

/**
 * Our team can pause someone, let them back or take them off while the app is open. This moves them to where they
 * belong now, wherever they are, and says "Welcome back" once.
 */
export function useGuard() {
  const { account, refresh } = useSession();
  const path = usePathname();
  const paused = !!pauseOf(account);

  useEffect(() => {
    if (!account) return;
    const back = !paused && backIsNew(account, seenMoments(account.profile.id));
    if (back && path === '/paused') return router.replace('/paused/back');
    if (!mayOpen(account, path)) return land(landing(account));
    if (back && path === '/home') router.push('/paused/back');
  }, [account, path, paused]);

  // While they are paused no other screen looks when they come back to the app.
  useEffect(() => {
    if (!paused) return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh().catch((error) => report(error, 'checking on a pause'));
    });
    return () => listener.remove();
  }, [paused, refresh]);
}
