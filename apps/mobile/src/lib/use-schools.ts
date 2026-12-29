import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useMatches } from '@/lib/matches';
import { report } from '@/lib/report';
import type { SchoolCard } from '@/lib/schools';
import { findSchools } from '@/lib/schools-api';

/** The schools near this sub. It looks again each time the screen is opened, and when an answer comes in. */
export function useSchools() {
  const { requests } = useMatches();
  /** Null until they are loaded the first time. What was found before stays while it looks again. */
  const [schools, setSchools] = useState<SchoolCard[] | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const newest = useRef(0);

  const look = useCallback(async () => {
    const turn = ++newest.current;
    try {
      const found = await findSchools();
      if (turn !== newest.current) return;
      setSchools(found);
      setProblem(null);
    } catch (error) {
      report(error, 'looking for schools');
      if (turn === newest.current) setProblem(error);
    }
  }, []);

  // `requests` is a new list whenever something moved, and the list of schools moves with it. It is only
  // in the list of what to watch: React Compiler drops it from a callback that doesn't use it.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const timer = setTimeout(look);
    return () => clearTimeout(timer);
  }, [focused, look, requests]);

  return { schools, problem, look };
}
