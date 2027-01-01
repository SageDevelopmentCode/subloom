import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { maySettle, signUpOf } from '@/lib/account';
import { fetchDays, fetchTeachers } from '@/lib/days-api';
import { onDaysChanged } from '@/lib/days-live';
import { isOffline } from '@/lib/errors';
import { report } from '@/lib/report';
import { tapped, type Mark, type SubRating, type Tap } from '@/lib/on-shift';
import type { MyReview } from '@/lib/reviews';
import { useSession } from '@/lib/session';
import { toAnswer, type Ask, type SchoolDay, type SubDay, type Teacher } from '@/lib/shifts';
import { keepTap, savedTaps, sendTaps } from '@/lib/taps';
import { useAction } from '@/lib/use-action';
import { useNow } from '@/lib/use-now';

type DaysState = {
  /** For a school: the days its teachers are out. Null until they are loaded, and for a sub. */
  schoolDays: SchoolDay[] | null;
  /** Days the school is closed, from today on. */
  closed: readonly string[];
  /** For a sub: who is asking, and what it said yes to. */
  asks: Ask[] | null;
  subDays: SubDay[] | null;
  /** Days a school says they did not work. */
  marks: Mark[];
  /** How many days they have worked, with the one this phone still has to send. */
  done: number;
  rating: SubRating | null;
  /** For a sub: what schools wrote about them. For a school: what it wrote and our team took off. Null until they are loaded. */
  reviews: MyReview[] | null;
  /** Clocks in or out. True when the server has it, false when it waits for a connection. Throws when the server said no. */
  tap: (tap: Tap) => Promise<boolean>;
  /** The days with a clock in or out that is still on this phone. */
  unsent: readonly string[];
  /** The days where the school does not know yet that they have to leave. */
  untold: readonly string[];
  /** Minutes from UTC on the school's clock. Only a school has one of its own. */
  offset: number;
  /** How far this phone's clock is behind the server's. */
  skew: number;
  /** Why they could not be loaded. What was there before stays. */
  loadError: unknown;
  /** Reads them again. Throws when that fails. */
  refresh: () => Promise<void>;
  /** For a school. Null until the first screen that needs them asks. They stay in memory, never on the phone. */
  teachers: Teacher[] | null;
  teachersError: unknown;
  refreshTeachers: () => Promise<Teacher[]>;
};

const DaysContext = createContext<DaysState | null>(null);

export function useDays() {
  const value = use(DaysContext);
  if (!value) throw new Error('useDays must be used inside <DaysProvider>');
  return value;
}

type Loaded = { who: string; schoolDays: SchoolDay[] | null; closed: string[]; asks: Ask[] | null; subDays: SubDay[] | null; marks: Mark[]; done: number; rating: SubRating | null; reviews: MyReview[]; offset: number; skew: number };

const NO_TAPS: Tap[] = [];
const NONE: string[] = [];
const NO_REVIEWS: MyReview[] = [];
/** How often a tap that could not be sent is tried again while the app is open. */
const AGAIN = 15_000;

/** Every day a teacher is out, or a sub is asked for. It works like `MatchesProvider`, and hears about news through it. */
export function DaysProvider({ children }: PropsWithChildren) {
  const { account } = useSession();
  const who = maySettle(account) ? account!.profile.id : null;
  // A pause, or being taken off, changes what a day says. The line for news closes then, so this can't wait for it.
  const standing = `${signUpOf(account)?.status}:${account?.pause?.id}:${account?.pause?.ended_at}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [teachers, setTeachers] = useState<{ who: string; list: Teacher[] } | null>(null);
  const [teachersError, setTeachersError] = useState<unknown>(null);
  // Kept on the phone, so they are still there after a restart without a connection.
  const [kept, setKept] = useState<{ who: string; taps: Tap[] } | null>(null);
  const taps = useMemo(() => (who ? (kept?.who === who ? kept.taps : savedTaps(who)) : NO_TAPS), [who, kept]);
  // A slow answer must not put back what a newer one already changed.
  const newest = useRef(0);

  const refresh = useCallback(async () => {
    if (!who) return;
    const turn = ++newest.current;
    try {
      const all = await fetchDays();
      if (turn !== newest.current) return;
      const skew = Date.parse(all.now) - Date.now();
      const reviews = all.reviews ?? NO_REVIEWS;
      setLoaded(all.offset === null
        ? { who, schoolDays: null, closed: NONE, asks: all.asks, subDays: all.days, marks: all.marks, done: all.done, rating: all.rating, reviews, offset: 0, skew }
        : { who, schoolDays: all.days, closed: all.closed ?? NONE, asks: null, subDays: null, marks: [], done: 0, rating: null, reviews, offset: all.offset, skew });
      setLoadError(null);
    } catch (error) {
      report(error, 'loading days to cover');
      if (turn === newest.current) setLoadError(error);
      throw error;
    }
  }, [who]);

  /** True once nothing is waiting any more. */
  const send = useCallback(async () => {
    if (!who) return true;
    try {
      await sendTaps(who);
      return true;
      // eslint-disable-next-line no-restricted-syntax -- Without a connection it waits. Anything else is thrown for whoever asked.
    } catch (error) {
      if (isOffline(error)) return false;
      throw error;
    } finally {
      // The days first, so a day never looks as if the tap was lost.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      await refresh().catch(() => {});
      setKept({ who, taps: savedTaps(who) });
    }
  }, [who, refresh]);

  const tap = useCallback(
    async (one: Tap) => {
      if (!who) return false;
      setKept({ who, taps: keepTap(who, one) });
      return send();
    },
    [who, send]
  );

  const waiting = taps.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const again = () => void send().catch((error) => report(error, 'sending a clock in, a clock out or that they have to leave'));
    const first = setTimeout(again, 1000);
    const timer = setInterval(again, AGAIN);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [waiting, send]);

  const refreshTeachers = useCallback(async () => {
    if (!who) return [];
    try {
      const list = await fetchTeachers();
      setTeachers({ who, list });
      setTeachersError(null);
      return list;
    } catch (error) {
      report(error, 'loading the teachers');
      setTeachersError(error);
      throw error;
    }
  }, [who]);

  useEffect(() => {
    if (!who) return;
    // A failure is kept in state for the screens to show.
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    const quietly = () => void refresh().catch(() => {});
    let timer = setTimeout(quietly);
    // One yes changes several rows, and each of them says so.
    const stop = onDaysChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(quietly, 120);
    });
    const listener = AppState.addEventListener('change', (state) => state === 'active' && quietly());
    return () => {
      clearTimeout(timer);
      stop();
      listener.remove();
    };
  }, [who, refresh, standing]);

  const value = useMemo<DaysState>(() => {
    const mine = who && loaded?.who === who ? loaded : null;
    return {
      schoolDays: mine?.schoolDays ?? null,
      closed: mine?.closed ?? NONE,
      asks: mine?.asks ?? null,
      subDays: mine?.subDays?.map((day) => tapped(day, taps)) ?? null,
      marks: mine?.marks ?? [],
      done: (mine?.done ?? 0) + taps.filter(({ shift, out }) => out && !mine?.subDays?.find(({ id }) => id === shift)?.times?.out_at).length,
      rating: mine?.rating ?? null,
      reviews: mine?.reviews ?? null,
      tap,
      unsent: taps.filter(({ in_at, out }) => in_at || out).map(({ shift }) => shift),
      untold: taps.filter(({ leave }) => leave).map(({ shift }) => shift),
      offset: mine?.offset ?? 0,
      skew: mine?.skew ?? 0,
      loadError,
      refresh,
      teachers: who && teachers?.who === who ? teachers.list : null,
      teachersError,
      refreshTeachers,
    };
  }, [who, loaded, taps, tap, loadError, refresh, teachers, teachersError, refreshTeachers]);
  return <DaysContext value={value}>{children}</DaysContext>;
}

/** The time on the server, kept up to date. A phone that runs a few minutes off would say the wrong thing about ten minutes. */
export function useDaysNow(every = 10_000): number {
  const { skew } = useDays();
  return useNow(every) + skew;
}

export const useDayAction = () => useAction(useDays().refresh);

/** How many days need whoever is signed in. */
export function useToAnswer(): number {
  const { schoolDays, asks, subDays, marks, offset } = useDays();
  const now = useDaysNow(30_000);
  if (schoolDays) return toAnswer({ now: '', offset, days: schoolDays }, now);
  return asks && subDays ? toAnswer({ offset: null, asks, days: subDays, marks }, now) : 0;
}

/** The teachers, read again each time a screen that shows them opens. */
export function useTeachers() {
  const { teachers, teachersError, refreshTeachers } = useDays();
  useEffect(() => {
    // eslint-disable-next-line no-restricted-syntax -- refreshTeachers reports it, and the screen shows it.
    const timer = setTimeout(() => void refreshTeachers().catch(() => {}));
    return () => clearTimeout(timer);
  }, [refreshTeachers]);
  return { teachers, error: teachersError, refresh: refreshTeachers };
}
