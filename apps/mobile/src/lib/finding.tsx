import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo } from 'react-native';

import { explainBriefly } from '@/lib/errors';
import { countSubs, fetchSaved, fetchSub, PAGE, saveSub, searchSubs } from '@/lib/find-api';
import { looser, startFilters, type Filters, type Looser } from '@/lib/find';
import { haptics } from '@/lib/haptics';
import { report } from '@/lib/report';
import type { SubView } from '@/lib/school-view';
import { useSession } from '@/lib/session';
import { firstName } from '@/lib/sub-options';

type FindState = {
  filters: Filters;
  setFilters: (filters: Filters) => void;
  /** Anyone seen so far, so a profile opens without waiting. */
  known: ReadonlyMap<string, SubView>;
  remember: (subs: readonly SubView[]) => void;
  /** Saves someone at once, and takes it back if the server says no. */
  toggleSaved: (sub: SubView) => void;
  /** What went wrong with the last heart. */
  saveProblem: string | null;
  /** Goes up when a heart changes, so the saved list knows to look again. */
  savedTurn: number;
};

const FindContext = createContext<FindState | null>(null);

export function useFinding() {
  const value = use(FindContext);
  if (!value) throw new Error('useFinding must be used inside <FindProvider>');
  return value;
}

/** What a school is looking for and who it has seen, shared by the list, the filters and the profiles. */
export function FindProvider({ children }: PropsWithChildren) {
  const { account } = useSession();
  const [picked, setFilters] = useState<Filters | null>(null);
  const start = useMemo(() => startFilters(account?.school), [account?.school]);
  const [known, setKnown] = useState<ReadonlyMap<string, SubView>>(new Map());
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [savedTurn, setSavedTurn] = useState(0);
  // One tap at a time for each sub, so a quick double tap ends where the finger did.
  const turns = useRef(new Map<string, number>());

  const remember = useCallback((subs: readonly SubView[]) => {
    setKnown((before) => new Map([...before, ...subs.map((sub) => [sub.id, sub] as const)]));
  }, []);

  const toggleSaved = useCallback((sub: SubView) => {
    const saved = !sub.saved;
    const turn = (turns.current.get(sub.id) ?? 0) + 1;
    turns.current.set(sub.id, turn);
    const show = (on: boolean) => setKnown((before) => new Map(before).set(sub.id, { ...(before.get(sub.id) ?? sub), saved: on }));
    show(saved);
    setSaveProblem(null);
    if (saved) haptics.success();
    else haptics.select();
    AccessibilityInfo.announceForAccessibility(saved ? `Saved ${firstName(sub.name)}` : 'Not saved anymore');
    saveSub(sub.id, saved).then(
      () => setSavedTurn((n) => n + 1),
      (error) => {
        report(error, 'saving a sub');
        if (turns.current.get(sub.id) !== turn) return;
        show(!saved);
        haptics.error();
        setSaveProblem(explainBriefly(error));
      }
    );
  }, []);

  const value = useMemo<FindState>(
    () => ({ filters: picked ?? start, setFilters, known, remember, toggleSaved, saveProblem, savedTurn }),
    [picked, start, known, remember, toggleSaved, saveProblem, savedTurn]
  );
  return <FindContext value={value}>{children}</FindContext>;
}

type Results = { filters: Filters; total: number; ids: string[] };

/** The search itself. What was found before stays on the screen while the next answer is on its way. */
export function useSearch() {
  const { filters, known, remember } = useFinding();
  const [results, setResults] = useState<Results | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [offer, setOffer] = useState<{ filters: Filters; way: Looser; total: number } | null>(null);
  const newest = useRef(0);

  const run = useCallback(async () => {
    const turn = ++newest.current;
    try {
      const { total, subs } = await searchSubs(filters);
      if (turn !== newest.current) return;
      remember(subs);
      setResults({ filters, total, ids: subs.map(({ id }) => id) });
      setProblem(null);
      setMore('idle');
      if (total > 0) return;
      const ways = looser(filters);
      const counts = await Promise.all(ways.map((way) => countSubs(way.filters)));
      if (turn !== newest.current) return;
      const works = counts.findIndex((count) => count > 0);
      setOffer(works < 0 ? null : { filters, way: ways[works], total: counts[works] });
    } catch (error) {
      report(error, 'searching for subs');
      if (turn === newest.current) setProblem(error);
    }
  }, [filters, remember]);

  useEffect(() => {
    // Several days can be tapped in a row. Only the last one needs an answer.
    const timer = setTimeout(run, 120);
    return () => clearTimeout(timer);
  }, [run]);

  async function loadMore() {
    if (!results || more === 'loading' || results.filters !== filters || results.ids.length >= results.total) return;
    const turn = newest.current;
    setMore('loading');
    try {
      const { total, subs } = await searchSubs(filters, results.ids.length);
      if (turn !== newest.current) return;
      remember(subs);
      // Someone new can push the list down by one, so the same person can come twice.
      setResults({ filters, total: subs.length < PAGE ? results.ids.length + subs.length : total, ids: [...new Set([...results.ids, ...subs.map(({ id }) => id)])] });
      setMore('idle');
    } catch (error) {
      report(error, 'loading more subs');
      if (turn === newest.current) setMore('failed');
    }
  }

  // While the next answer comes the last one stays. If it never comes, the last one answers another question.
  const outdated = !!problem && results?.filters !== filters;
  return {
    subs: outdated ? null : (results?.ids.flatMap((id) => known.get(id) ?? []) ?? null),
    total: results?.total ?? 0,
    /** The filters changed and the answer isn't here yet. */
    searching: !problem && results?.filters !== filters,
    problem,
    offer: offer?.filters === filters ? offer : null,
    more,
    loadMore,
    again: run,
  };
}

/** Everyone they saved. Someone whose heart was just taken off stays until the list is read again. */
export function useSaved(active: boolean) {
  const { known, remember, savedTurn } = useFinding();
  const [ids, setIds] = useState<string[] | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const load = useCallback(async () => {
    try {
      const subs = await fetchSaved();
      remember(subs);
      setIds(subs.map(({ id }) => id));
      setProblem(null);
    } catch (error) {
      report(error, 'loading saved subs');
      setProblem(error);
    }
  }, [remember]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(load);
    return () => clearTimeout(timer);
  }, [active, load, savedTurn]);

  const subs = ids?.flatMap((id) => known.get(id) ?? []).filter((sub) => sub.saved) ?? null;
  return { saved: subs, problem, again: load };
}

/** How many subs a set of filters would find, a moment after it stops changing. Null while it is counting. */
export function useCount(filters: Filters): { count: number | null; failed: boolean } {
  const [known, setKnown] = useState<{ filters: Filters; count: number | null } | null>(null);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const count = await countSubs(filters);
        if (current) setKnown({ filters, count });
      } catch (error) {
        report(error, 'counting subs for the filters');
        if (current) setKnown({ filters, count: null });
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [filters]);
  const mine = known?.filters === filters ? known : null;
  return { count: mine?.count ?? null, failed: mine !== null && mine.count === null };
}

/** One sub for their own screen. Someone who came by a list is there at once, and anyone else is looked up. */
export function useSub(id: string) {
  const { known, remember } = useFinding();
  const sub = known.get(id) ?? null;
  const [problem, setProblem] = useState<unknown>(null);
  const [gone, setGone] = useState(false);

  /** Reads them again, for when the server says something changed. */
  const look = useCallback(async () => {
    try {
      const fresh = await fetchSub(id);
      if (fresh) remember([fresh]);
      setGone(!fresh);
      setProblem(null);
      return fresh;
    } catch (error) {
      report(error, 'opening a sub');
      setProblem(error);
      return null;
    }
  }, [id, remember]);

  const missing = !sub;
  useEffect(() => {
    if (!missing) return;
    const timer = setTimeout(look);
    return () => clearTimeout(timer);
  }, [missing, look]);

  return { sub, gone, problem, look };
}
