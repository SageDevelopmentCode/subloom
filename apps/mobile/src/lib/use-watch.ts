import { useNavigation } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { haptics } from '@/lib/haptics';
import { land } from '@/lib/land';
import { landing } from '@/lib/next-route';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';

/**
 * The team can answer, or change its answer, while the app is in the background. This looks again when
 * the person comes back and opens where they belong now. `here` is where they belong until then, or
 * null when nobody but them can change anything. Returns a way to look right away.
 */
export function useWatch(here: ReturnType<typeof landing>[0] | null) {
  const { refresh } = useSession();
  const navigation = useNavigation();

  const look = useCallback(async () => {
    const paths = landing(await refresh());
    // Inside the app, `useGuard` moves them.
    if (paths[0] === here || here === '/home') return;
    // Only a yes is good news.
    if (paths[0] === '/home') haptics.success();
    land(paths);
  }, [refresh, here]);

  useEffect(() => {
    if (!here) return;
    const listener = AppState.addEventListener('change', (state) => {
      // Only the screen in front looks, so two of them don't both move the person on.
      if (state === 'active' && navigation.isFocused()) {
        look().catch((error) => report(error, 'checking for an answer'));
      }
    });
    return () => listener.remove();
  }, [here, look, navigation]);

  return look;
}
