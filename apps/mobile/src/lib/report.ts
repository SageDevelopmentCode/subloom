import 'expo-sqlite/localStorage/install';

import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { createErrorQueue } from '@/lib/error-queue';
import { supabase } from '@/lib/supabase';

// Kept up to date here because a crash leaves no time to ask.
let signedInAs: string | null = null;

const queue = createErrorQueue({
  storage: {
    getItem: (key) => globalThis.localStorage?.getItem(key) ?? null,
    setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
  },
  async userId() {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  },
  async send(report) {
    const { error, status } = await supabase.rpc('report_error', {
      ...report,
      source: 'mobile',
      app_version: Constants.expoConfig?.version,
      platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim(),
      test_build: __DEV__,
    });
    if (!error) return 'done';
    if (__DEV__) console.warn('Could not report an error', status, error.message);
    // Only a report the database will never accept is worth throwing away.
    return status === 400 || status === 403 || status === 422 ? 'done' : 'later';
  },
});

const flush = () => void queue.flush().catch(() => {});

/**
 * Tells the team in Discord that something broke. Call it in every `catch`, and for every Supabase
 * `error` that isn't part of normal use. `place` finishes the sentence "Error while ...".
 *
 * Never throws and never makes anyone wait. Problems people cause or can fix themselves, such as no
 * connection, are left out. See `isExpected`.
 */
export function report(error: unknown, place: string, { typedEmail }: { typedEmail?: string } = {}) {
  try {
    if (!queue.add(error, place, { typedEmail, userId: signedInAs })) return;
    if (__DEV__) console.warn(`Error while ${place}`, error);
    // Supabase can be in the middle of its own sign-in work, and must not be asked for more until then.
    setTimeout(flush);
  } catch {
    // Reporting an error must never cause another one.
  }
}

/** Catches what no `catch` did, and sends what the last run could not. Call once, when the app starts. */
export function watchForErrors() {
  supabase.auth.onAuthStateChange((_event, session) => {
    signedInAs = session?.user.id ?? null;
    setTimeout(flush);
  });

  if (Platform.OS === 'web') return;
  const before = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    report(error, isFatal ? 'using the app, which then closed' : 'using the app');
    before(error, isFatal);
  });

  // React Native only watches forgotten promises in development, where it shows its own warning.
  if (!__DEV__) {
    const { HermesInternal } = globalThis as { HermesInternal?: { enablePromiseRejectionTracker?: (options: object) => void } };
    HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (_id: number, error: unknown) => report(error, 'doing something in the background'),
    });
  }
}
