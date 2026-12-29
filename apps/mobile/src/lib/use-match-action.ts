import { useMatches } from '@/lib/matches';
import { useAction } from '@/lib/use-action';

/** Does one thing to a match at a time, reads it again, and says what went wrong. */
export const useMatchAction = () => useAction(useMatches().refresh);
