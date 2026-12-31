import { router } from 'expo-router';

import { call, type Action } from '@/components/day/actions';
import { addressOf } from '@/lib/match';
import { useMatches } from '@/lib/matches';
import type { SubDay } from '@/lib/shifts';
import { useIsHeld } from '@/lib/use-held';

export const toChat = (day: SubDay) => router.push({ pathname: '/chat/[id]', params: { id: day.match_id } });

/** How to reach the school. The address and phone are only there while they are on its bench. */
export function useSchool(day: SubDay) {
  const { matches } = useMatches();
  const match = matches?.find(({ id }) => id === day.match_id);
  const school = match?.status === 'bench' ? match.school : null;
  const address = school && addressOf(school);
  const phone = school?.phone ?? day.phone ?? null;
  const held = useIsHeld();
  const message: Action[] = match && !held ? [{ icon: 'chat', label: 'Message', spoken: `Message ${day.school}`, onPress: () => toChat(day) }] : [];
  const ring: Action[] = phone ? [{ icon: 'phone', label: 'Call', spoken: `Call ${day.school}`, onPress: () => call(phone) }] : [];
  return { hasChat: !!match && !held, person: school?.person ?? null, address, phone, message, ring };
}
