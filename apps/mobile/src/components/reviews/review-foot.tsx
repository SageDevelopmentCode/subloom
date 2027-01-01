import { router } from 'expo-router';

import { QuietLine } from '@/components/reviews/quiet-line';
import { Note } from '@/components/ui/notice';
import { useDays, useDaysNow } from '@/lib/days';
import { daysLeft, standingOf } from '@/lib/reviews';
import { byPhone } from '@/lib/safety';
import { useIsHeld } from '@/lib/use-held';
import { useSeeReview } from '@/lib/use-see-review';

/** Under a review: what someone can do about it, or where our look at it is. Nothing when there is nothing to do. */
export function ReviewFoot({ id, here = false }: { /** The day it is about. */ id: string; /** On its own page already. */ here?: boolean }) {
  const { reviews } = useDays();
  const now = useDaysNow(30_000);
  const held = useIsHeld();
  const review = reviews?.find((one) => one.id === id);
  useSeeReview(review);
  if (!review) return null;
  const open = () => router.push({ pathname: '/reviews/[id]', params: { id } });

  switch (standingOf(review, now)) {
    case 'open':
      // The days of a pause are added once it is over, so nothing runs out.
      if (held) return <Note icon="clock">Something wrong with it? You can ask us once you are back. You lose no time.</Note>;
      return <QuietLine label="Something wrong?" end={daysLeft(review.ask_by!, now)} hint="Opens it so you can ask our team to look" onPress={() => router.push({ pathname: '/reviews/[id]/ask', params: { id } })} />;
    case 'asked':
      return here ? null : <QuietLine label="Our team is looking" end={`By ${byPhone(review.ask!.decide_by, now)}`} onPress={open} />;
    case 'stays':
      return here ? null : <QuietLine label="We checked, and it stays" end="See why" onPress={open} />;
    case 'removed':
      return here ? null : <QuietLine label={review.found === undefined ? 'We took this review off' : 'We took your review off'} end="See more" onPress={open} />;
    default:
      return null;
  }
}
