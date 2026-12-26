import type { Account } from '@/lib/account';
import { firstUnfinished, lastQuestion } from '@/lib/questions';

/**
 * Where someone belongs when the app opens or they finish signing in. The last route is the screen
 * they see, and any before it are what Back returns to.
 */
export function landing(account: Account | null) {
  if (account?.profile.role !== 'school') return ['/start'] as const;

  switch (account.school?.status) {
    case 'in_review':
    case 'waitlist':
      return ['/school/review'] as const;
    case 'needs_more':
    case 'declined':
      return ['/school/checklist'] as const;
    case 'approved':
      return ['/home'] as const;
  }

  const next = firstUnfinished(account) ?? lastQuestion();
  // The checklist only helps once there is something on it.
  return [next.step === 1 ? '/start' : '/school/checklist', next.route] as const;
}
