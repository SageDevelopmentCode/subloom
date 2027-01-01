import { isAuthSessionMissingError, type Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import type { Account } from '@/lib/account';
import { isOffline } from '@/lib/errors';
import { report } from '@/lib/report';
import { fetchAccount } from '@/lib/school-api';
import { clearDrafts } from '@/lib/school-draft';
import { supabase } from '@/lib/supabase';
import { forgetChats } from '@/lib/use-chat';

type SessionState = {
  session: Session | null;
  /** The signed-in person's profile and school. Null when signed out or not loaded yet. */
  account: Account | null;
  /** True until we know who this is and what they have done so far. */
  isLoading: boolean;
  /** Why the account could not be loaded. Call `refresh` to try again. */
  loadError: unknown;
  /** Reads the account again and returns it. Throws when that fails. */
  refresh: () => Promise<Account | null>;
};

/** How often opening the account is tried again without a connection. */
const AGAIN = 5000;

/** Supabase signs this phone out by itself when the answer is no. */
async function stillSignedIn() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return isAuthSessionMissingError(error) ? undefined : report(error, 'checking if this phone is still signed in');
  const { data: kept } = await supabase.auth.getSession();
  if (!kept.session || kept.session.user.email === data.user.email) return;
  // Their email changed since. This brings the new one to the phone.
  const { error: failure } = await supabase.auth.refreshSession();
  if (failure) report(failure, 'getting a new email on this phone');
}

const SessionContext = createContext<SessionState | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside <SessionProvider>');
  }
  return value;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [auth, setAuth] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: false });
  const [loaded, setLoaded] = useState<Account | null>(null);
  const [failed, setFailed] = useState<{ userId: string; error: unknown } | null>(null);

  useEffect(() => {
    // Fires once straight away with the saved session, then on every sign-in, sign-out and refresh.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setAuth({ session, ready: true });
      if (event === 'SIGNED_OUT') {
        clearDrafts();
        forgetChats();
        setLoaded(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    // Asked for here, not read from state, so it works in the same moment as a sign-in.
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return null;
    void stillSignedIn();
    try {
      const account = await fetchAccount(userId);
      setFailed(null);
      setLoaded(account);
      // The account was deleted while this phone was signed in.
      if (!account) await supabase.auth.signOut({ scope: 'local' });
      return account;
    } catch (error) {
      // Signed out while it was loading, so there is no account to open any more.
      const { data: still } = await supabase.auth.getSession();
      if (still.session?.user.id !== userId) return null;
      report(error, 'opening their account');
      setFailed({ userId, error });
      throw error;
    }
  }, []);

  const userId = auth.session?.user.id;
  useEffect(() => {
    if (!userId) return;
    // Supabase must finish its own sign-in work before it is asked for anything else.
    // A failure is kept in state for the screen to show.
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it.
    const timer = setTimeout(() => refresh().catch(() => {}));
    return () => clearTimeout(timer);
  }, [userId, refresh]);

  // A phone that was signed out from elsewhere keeps its key for up to an hour. Asking ends that right away.
  useEffect(() => {
    if (!userId) return;
    const listener = AppState.addEventListener('change', (state) => state === 'active' && void stillSignedIn());
    return () => listener.remove();
  }, [userId]);

  // Opened without a connection. It comes back by itself, and so does a clock-in that waits for it.
  const offline = !!failed && failed.userId === userId && isOffline(failed.error);
  useEffect(() => {
    if (!offline) return;
    // eslint-disable-next-line no-restricted-syntax -- refresh reports it, and the next try is soon.
    const again = () => void refresh().catch(() => {});
    const timer = setInterval(again, AGAIN);
    const listener = AppState.addEventListener('change', (state) => state === 'active' && again());
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [offline, refresh]);

  const value = useMemo<SessionState>(() => {
    const account = loaded && loaded.profile.id === userId ? loaded : null;
    const loadError = !account && failed?.userId === userId ? failed?.error : null;
    return {
      session: auth.session,
      account,
      isLoading: !auth.ready || (!!userId && !account && !loadError),
      loadError,
      refresh,
    };
  }, [auth, loaded, failed, userId, refresh]);

  return <SessionContext value={value}>{children}</SessionContext>;
}
