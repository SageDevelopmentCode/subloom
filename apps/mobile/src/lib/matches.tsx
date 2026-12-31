import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { signUpOf } from '@/lib/account';
import { fetchKnownInvites, type KnownInvite } from '@/lib/bench-api';
import { daysChanged } from '@/lib/days-live';
import type { Match } from '@/lib/match';
import { fetchMatches, seeMatch } from '@/lib/match-api';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import type { Report } from '@/lib/safety';
import { fetchReports } from '@/lib/safety-api';
import type { BenchRequest, Opening } from '@/lib/schools';
import { fetchOpening, fetchRequests } from '@/lib/schools-api';
import { supabase } from '@/lib/supabase';

type MatchesState = {
  /** Null until they are loaded the first time. */
  matches: Match[] | null;
  /** People a school knows, who it asked by email and who did not answer yet. */
  invites: KnownInvite[];
  /** Subs that ask to join a bench: who is waiting for this school, or every school this sub asked lately. */
  requests: BenchRequest[];
  /** Whether subs can find this school. Null when it never turned that on. */
  opening: Opening | null;
  /** What they told our team, the newest first. */
  reports: Report[];
  /** Why they could not be loaded. What was there before stays. */
  loadError: unknown;
  /** Reads them again. Throws when that fails. */
  refresh: () => Promise<Match[]>;
  /** Takes the dot off one that was just opened. */
  see: (match: Match) => void;
};

const NO_REPORTS: Report[] = [];

const MatchesContext = createContext<MatchesState | null>(null);

export function useMatches() {
  const value = use(MatchesContext);
  if (!value) throw new Error('useMatches must be used inside <MatchesProvider>');
  return value;
}

/**
 * Every invite and chat of whoever is signed in, for the tabs, the bench and the chats. The rest of the
 * app works without it, so a failure is only shown where the matches are.
 */
export function MatchesProvider({ children }: PropsWithChildren) {
  const { account, refresh: openAccount } = useSession();
  // Nobody has any before they are approved.
  const who = signUpOf(account)?.status === 'approved' ? account!.profile.id : null;
  const asSchool = !!account?.school;
  const [loaded, setLoaded] = useState<{ who: string; matches: Match[]; invites: KnownInvite[]; requests: BenchRequest[]; opening: Opening | null; reports: Report[] } | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  // A slow answer must not put back what a newer one already changed.
  const newest = useRef(0);

  const refresh = useCallback(async () => {
    if (!who) return [];
    const turn = ++newest.current;
    try {
      const [matches, invites, requests, opening, reports] = await Promise.all([
        fetchMatches(),
        asSchool ? fetchKnownInvites() : [],
        fetchRequests(),
        asSchool ? fetchOpening() : null,
        fetchReports(),
      ]);
      if (turn === newest.current) {
        setLoaded({ who, matches, invites, requests, opening, reports });
        setLoadError(null);
      }
      return matches;
    } catch (error) {
      report(error, 'loading invites and chats');
      if (turn === newest.current) setLoadError(error);
      throw error;
    }
  }, [who, asSchool]);

  useEffect(() => {
    if (!who) return;
    // A failure is kept in state for the screens to show.
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    const quietly = () => void refresh().catch(() => {});
    const timer = setTimeout(quietly);
    // The other side can answer while the app is closed.
    const listener = AppState.addEventListener('change', (state) => state === 'active' && quietly());
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [who, refresh]);

  // The database says when something changed, and never what. Reading it again answers that.
  useEffect(() => {
    if (!who) return;
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      // One step can say it twice.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      timer = setTimeout(() => void refresh().catch(() => {}), 120);
    };
    const channel = supabase
      .channel(`person:${who}`, { config: { private: true } })
      .on('broadcast', { event: 'match' }, soon)
      .on('broadcast', { event: 'days' }, daysChanged)
      // Our team paused them, asked them something, or let them back.
      // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
      .on('broadcast', { event: 'account' }, () => void openAccount().catch(() => {}))
      .subscribe((status, error) => {
        // Also after a lost connection, when something may have been missed.
        if (status === 'SUBSCRIBED') {
          soon();
          daysChanged();
        }
        // It connects again by itself. Not being let in is the only thing the team can fix.
        else if (error && /unauthorized|permission/i.test(error.message)) report(error, 'listening for news in a chat');
      });
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel).catch((error) => report(error, 'closing the line for chat news'));
    };
  }, [who, refresh, openAccount]);

  const see = useCallback((match: Match) => {
    if (!match.unseen) return;
    setLoaded((now) => now && { ...now, matches: now.matches.map((one) => (one.id === match.id ? { ...one, unseen: false } : one)) });
    // The dot only comes back.
    seeMatch(match.id).catch((error) => report(error, 'marking a chat as seen'));
  }, []);

  const value = useMemo<MatchesState>(
    () => {
      const mine = who && loaded?.who === who ? loaded : null;
      return {
        matches: mine?.matches ?? null,
        invites: mine?.invites ?? [],
        requests: mine?.requests ?? [],
        opening: mine?.opening ?? null,
        reports: mine?.reports ?? NO_REPORTS,
        loadError,
        refresh,
        see,
      };
    },
    [who, loaded, loadError, refresh, see]
  );
  return <MatchesContext value={value}>{children}</MatchesContext>;
}
