import { createContext, use, useMemo, useState, type PropsWithChildren } from 'react';

import { useFinding } from '@/lib/finding';
import { firstMessage, type Reason } from '@/lib/match';
import type { SubView } from '@/lib/school-view';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';
import { DAYS, type Day } from '@/lib/week';

type InviteDraft = {
  sub: SubView;
  /** The sub's first name. */
  name: string;
  /** The days the sub is free, half days too. */
  free: Day[];
  days: Day[];
  setDays: (days: Day[]) => void;
  reasons: Reason[];
  setReasons: (reasons: Reason[]) => void;
  message: string;
  setMessage: (message: string) => void;
  /** Reads the sub again. */
  look: () => Promise<SubView | null>;
  onSent: (match: string, emailed: boolean) => void;
};

const Context = createContext<InviteDraft | null>(null);

export const freeDays = ({ mornings, afternoons }: SubView): Day[] =>
  DAYS.map(({ value }) => value).filter((day) => mornings.includes(day) || afternoons.includes(day));

type InviteDraftProviderProps = PropsWithChildren<Pick<InviteDraft, 'sub' | 'look' | 'onSent'>>;

/** What the school has answered so far. It is kept over the questions, so going back never loses anything. */
export function InviteDraftProvider({ sub, look, onSent, children }: InviteDraftProviderProps) {
  const { account } = useSession();
  const { filters } = useFinding();
  // The days they were searching for, or the only day there is.
  const [days, setDays] = useState<Day[]>(() => {
    const free = freeDays(sub);
    return free.length === 1 ? free : free.filter((day) => filters.days.includes(day));
  });
  const [reasons, setReasons] = useState<Reason[]>(['same_day']);
  // Null until they change it, so the words can follow the days.
  const [own, setOwn] = useState<string | null>(null);

  const school = account?.school;
  const value = useMemo<InviteDraft>(() => {
    const { age_min: min, age_max: max, teaching_styles: styles = [] } = school ?? {};
    const ages = min != null && max != null ? { min, max } : null;
    return {
      sub, look, onSent, days, setDays, reasons, setReasons,
      name: firstName(sub.name),
      free: freeDays(sub),
      message: own ?? firstMessage({ subName: sub.name, ages, styles, days }),
      setMessage: setOwn,
    };
  }, [sub, look, onSent, days, reasons, own, school]);
  return <Context value={value}>{children}</Context>;
}

export function useInviteDraft(): InviteDraft {
  const draft = use(Context);
  if (!draft) throw new Error('useInviteDraft needs an InviteDraftProvider');
  return draft;
}
