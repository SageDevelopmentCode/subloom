import type { Account } from '@/lib/account';

export type Step = 1 | 2 | 3 | 4 | 5;
export const STEPS: readonly Step[] = [1, 2, 3, 4, 5];

export type Question = {
  id: string;
  step: Step;
  route: `/${'school' | 'sub'}/${string}`;
  /** False when an earlier answer makes this one pointless. */
  asks?: (account: Account) => boolean;
  done: (account: Account) => boolean;
  /** Not an answer, so its step reads as done without it. */
  extra?: boolean;
};

/**
 * What comes next, what is left, and how far along someone is, for one list of questions. Schools and
 * subs each have a list. `camera` is the screen that belongs with the photos it takes.
 */
export function createFlow<const Q extends Question>(all: readonly Q[], camera: string) {
  type Id = Q['id'];

  /** The questions this person gets asked in a step. */
  function asked(account: Account | null, step: Step) {
    return all.filter((q) => q.step === step && (!account || !q.asks || q.asks(account)));
  }

  /** False when earlier answers take the whole step away. */
  function isStepAsked(account: Account, step: Step): boolean {
    return asked(account, step).length > 0;
  }

  function isStepDone(account: Account, step: Step): boolean {
    return asked(account, step).every((q) => q.extra || q.done(account));
  }

  function firstUnfinished(account: Account | null): Q | null {
    if (!account) return all[0];
    return STEPS.flatMap((step) => asked(account, step)).find((q) => !q.done(account)) ?? null;
  }

  function lastQuestion(): Q {
    return all[all.length - 1];
  }

  /** Where tapping a step on the checklist goes. The email can't change, so step 1 starts at the name. */
  function stepStart(account: Account, step: Step): Q['route'] {
    return asked(account, step).find((q) => q.id !== 'email' && q.id !== 'code')!.route;
  }

  /**
   * After an answer: the next question in the same step, even if it already has an answer, so a step
   * always reads the same way. At the end of a step, whatever is still missing. Null when nothing is.
   */
  function questionAfter(account: Account, id: Id): Q | null {
    const { step } = all.find((q) => q.id === id)!;
    const rest = asked(account, step);
    // An answer can take its own question off the list, so look for what comes later in the full order.
    const order = all.findIndex((q) => q.id === id);
    return rest.find((q) => all.indexOf(q) > order) ?? firstUnfinished(account);
  }

  /** How far along a screen is: its step, and how much of that step is behind it, from 0 to 1. */
  function progressAt(account: Account | null, path: string): { step: Step; part: number } | null {
    const at = all.find((q) => (path === camera ? q.id === 'photos' : q.route === path));
    if (!at) return null;
    const inStep = asked(account, at.step);
    return { step: at.step, part: Math.max(inStep.indexOf(at), 0) / inStep.length };
  }

  return { isStepAsked, isStepDone, firstUnfinished, lastQuestion, stepStart, questionAfter, progressAt };
}
