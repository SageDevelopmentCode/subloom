import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useDays, useDaysNow } from '@/lib/days';
import { seenMoments } from '@/lib/moments-seen';
import { isNews, type MyReview } from '@/lib/reviews';
import { useSession } from '@/lib/session';

/** Reviews our team decided about that they have not read yet on this phone. */
export function useReviewNews(): MyReview[] {
  const { account } = useSession();
  const { reviews } = useDays();
  const now = useDaysNow(30_000);
  const userId = account?.profile.id ?? '';
  const [seen, setSeen] = useState(() => seenMoments(userId));
  // Coming back from one of them, it is no news any more.
  useFocusEffect(useCallback(() => setSeen(seenMoments(userId)), [userId]));
  return (reviews ?? []).filter((review) => isNews(review, seen, now));
}
