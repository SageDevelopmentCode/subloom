import { router } from 'expo-router';

import type { Account, Side } from '@/lib/account';
import { questionAfter, type QuestionId } from '@/lib/questions';
import { clearDraft } from '@/lib/school-draft';
import { subFlow, type SubQuestionId } from '@/lib/sub-questions';
import { useStep } from '@/lib/use-step';

/** The questions both sign-ups ask, each with its own copy of the screen. */
export type SharedQuestionId = QuestionId & SubQuestionId;

/** Opens whatever comes after a question, or the checklist once nothing is missing. */
export function goOn(account: Account, id: QuestionId, side?: 'school'): void;
export function goOn(account: Account, id: SubQuestionId, side: 'sub'): void;
export function goOn(account: Account, id: SharedQuestionId, side: Side): void;
export function goOn(account: Account, id: QuestionId | SubQuestionId, side: Side = 'school') {
  const next = side === 'sub' ? subFlow.questionAfter(account, id as SubQuestionId) : questionAfter(account, id as QuestionId);
  if (next) router.push(next.route);
  else router.dismissTo(`/${side}/checklist`);
}

/** Everything a question needs to save its answer and move on. */
export function useQuestion(id: QuestionId, side?: 'school'): ReturnType<typeof useAnswer>;
export function useQuestion(id: SubQuestionId, side: 'sub'): ReturnType<typeof useAnswer>;
export function useQuestion(id: SharedQuestionId, side: Side): ReturnType<typeof useAnswer>;
export function useQuestion(id: QuestionId | SubQuestionId, side: Side = 'school') {
  return useAnswer(id as SharedQuestionId, side);
}

function useAnswer(id: SharedQuestionId, side: Side) {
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
        (latest) => goOn(latest, id, side)
      ),
  };
}
