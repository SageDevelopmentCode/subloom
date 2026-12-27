import { router } from 'expo-router';
import { Keyboard } from 'react-native';

import type { Side } from '@/lib/account';
import type { landing } from '@/lib/next-route';

/**
 * Starts the app again at the given screens, so Back can't reach anything that came before. The
 * last path is the one shown. The router runs all of this in one go, so nothing flashes past.
 */
export function land(paths: ReturnType<typeof landing> | readonly ['/start'] | readonly [`/${Side}/checklist`] | readonly [`/${Side}/review`]) {
  const [first, ...rest] = paths;
  // Android would keep it open over a screen with nothing to type.
  Keyboard.dismiss();
  // The start screen is always the bottom of the stack, or takes the place of what is.
  router.dismissTo('/start');
  if (first !== '/start') router.replace(first);
  for (const path of rest) router.push(path);
}
