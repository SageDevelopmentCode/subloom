import type { Account } from '@/lib/account';
import { firstUnfinished, lastQuestion } from '@/lib/questions';
import { pauseOf } from '@/lib/safety';
import { subFlow } from '@/lib/sub-questions';

/**
 * Where someone belongs when the app opens or they finish signing in. The last route is the screen
 * they see, and any before it are what Back returns to.
 */
export function landing(account: Account | null) {
  if (account?.profile.role === 'sub') return subLanding(account);
  if (account?.profile.role !== 'school') return ['/start'] as const;

  switch (account.school?.status) {
    case 'in_review':
    case 'waitlist':
      return ['/school/review'] as const;
    case 'needs_more':
    case 'declined':
      return ['/school/checklist'] as const;
    case 'approved':
      return [pauseOf(account) ? '/paused' : '/home'] as const;
  }

  const next = firstUnfinished(account) ?? lastQuestion();
  // The checklist only helps once there is something on it.
  return [next.step === 1 ? '/start' : '/school/checklist', next.route] as const;
}

function subLanding(account: Account) {
  switch (account.sub?.status) {
    case 'in_review':
    case 'waitlist':
      return ['/sub/review'] as const;
    case 'needs_more':
    case 'declined':
      return ['/sub/checklist'] as const;
    case 'approved':
      return [pauseOf(account) ? '/paused' : '/home'] as const;
  }

  const next = subFlow.firstUnfinished(account) ?? subFlow.lastQuestion();
  return [next.step === 1 ? '/start' : '/sub/checklist', next.route] as const;
}
