import { useEffect, useState } from 'react';

import { report } from '@/lib/report';
import { fetchInviters, type Inviter } from '@/lib/schools-api';
import { useSession } from '@/lib/session';

// Kept in memory, so the welcome opens with the name of the school already on it.
let known: { userId: string; list: Inviter[] } | null = null;

/** Schools that asked this person by email, before they had a profile. */
export async function loadInviters(userId: string): Promise<Inviter[]> {
  const list = await fetchInviters();
  known = { userId, list };
  return list;
}

/** Null until they are loaded. A failure is an empty list, because a sign-up goes on without them. */
export function useInviters() {
  const { session } = useSession();
  const userId = session?.user.id ?? '';
  const [list, setList] = useState<Inviter[] | null>(() => (known && known.userId === userId ? known.list : null));

  useEffect(() => {
    if (!userId || list) return;
    let here = true;
    loadInviters(userId)
      .then((found) => here && setList(found))
      .catch((error) => {
        report(error, 'looking for schools that invited them');
        if (here) setList([]);
      });
    return () => {
      here = false;
    };
  }, [userId, list]);

  /** After "I do not know this school". */
  function forget(id: string) {
    const left = (list ?? []).filter((one) => one.id !== id);
    known = { userId, list: left };
    setList(left);
    return left;
  }

  return { inviters: list, forget };
}
