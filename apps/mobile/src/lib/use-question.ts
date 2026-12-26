import { router } from 'expo-router';

import type { Account } from '@/lib/account';
import { questionAfter, type QuestionId } from '@/lib/questions';
import { clearDraft } from '@/lib/school-draft';
import { useStep } from '@/lib/use-step';

/** Opens whatever comes after a question, or the checklist once nothing is missing. */
export function goOn(account: Account, id: QuestionId) {
  const next = questionAfter(account, id);
  if (next) router.push(next.route);
  else router.dismissTo('/school/checklist');
}

/** Everything a question needs to save its answer and move on. */
export function useQuestion(id: QuestionId) {
  const { save, ...step } = useStep();
  return {
    ...step,
    /** `work` can return false to stay here, when the screen already shows why. */
    answer: (work: (account: Account) => Promise<void | false>) =>
      save(
        async (account) => {
          if ((await work(account)) === false) return false;
          clearDraft(id);
        },
        (latest) => goOn(latest, id)
      ),
  };
}
