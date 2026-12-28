import { createContext, use, useState, type PropsWithChildren } from 'react';

import { useCheckAnswers } from '@/components/match/check-fields';
import type { Knows } from '@/lib/known';
import { firstName } from '@/lib/sub-options';
import { useLeaveGuard } from '@/lib/use-leave-guard';

function useAnswers(onSent: (name: string) => void) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [knows, setKnows] = useState<Knows | null>(null);
  const [checked, setChecked] = useState<'no' | 'yes' | null>(null);
  const check = useCheckAnswers();
  return {
    name, setName, email, setEmail, knows, setKnows, checked, setChecked, check, onSent,
    /** What the questions call them. */
    first: firstName(name.trim()) || 'this person',
  };
}

const Context = createContext<ReturnType<typeof useAnswers> | null>(null);

/** What the school has answered so far. It is kept over the questions, so going back never loses anything. */
export function KnownDraftProvider({ onSent, children }: PropsWithChildren<{ onSent: (name: string) => void }>) {
  const answers = useAnswers(onSent);
  useLeaveGuard(!!(answers.name.trim() || answers.email.trim()), 'The invite is not sent yet.');
  return <Context value={answers}>{children}</Context>;
}

export function useKnownDraft() {
  const draft = use(Context);
  if (!draft) throw new Error('useKnownDraft needs a KnownDraftProvider');
  return draft;
}
