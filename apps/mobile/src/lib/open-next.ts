import { router } from 'expo-router';
import { Linking } from 'react-native';

import type { Match } from '@/lib/match';
import { report } from '@/lib/report';
import type { Next, NextButton } from '@/lib/steps';

/** Opens what the button beside the next thing is for. False when that is more words, which each screen shows its own way. */
export function openNext(match: Match, next: Next, button: NextButton | null): boolean {
  const params = { id: match.id };
  switch (button?.to) {
    case 'times':
      router.push({ pathname: '/chat/[id]/times', params: { ...params, kind: next.meeting! } });
      return true;
    case 'check':
      router.push({ pathname: '/chat/[id]/check', params });
      return true;
    case 'hire':
      router.push({ pathname: '/chat/[id]/hire', params });
      return true;
    case 'join':
      void Linking.openURL(match.interview!.link!).catch((error) => report(error, 'opening a video call'));
      return true;
    default:
      return false;
  }
}
