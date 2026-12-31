import { signUpOf } from '@/lib/account';
import { pauseOf } from '@/lib/safety';
import { useSession } from '@/lib/session';

/** Our team has them paused, or took them off. Pay and their own account stay open, and nothing else. */
export function useIsHeld(): boolean {
  const { account } = useSession();
  return signUpOf(account)?.status === 'declined' || !!pauseOf(account);
}
