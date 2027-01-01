import { useEffect } from 'react';

import { useDays } from '@/lib/days';
import { seeReview } from '@/lib/days-api';
import { report } from '@/lib/report';
import type { MyReview } from '@/lib/reviews';

/** Tells the server once that they opened it. Until that arrives, their two weeks to ask have not started. */
export function useSeeReview(review: MyReview | undefined) {
  const { refresh } = useDays();
  const id = review?.new ? review.id : null;
  useEffect(() => {
    if (!id) return;
    seeReview(id)
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      .then(() => refresh().catch(() => {}))
      .catch((error) => report(error, 'saving that a review was opened'));
  }, [id, refresh]);
}
