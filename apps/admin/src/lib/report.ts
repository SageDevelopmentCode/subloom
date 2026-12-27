import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { env, isLocal } from '@/lib/env';
import { describe } from '@mobile/lib/errors';
import type { Database } from '@mobile/types/database.types';

/**
 * Tells the team in Discord that something broke. Call it in every `catch`, and for every Supabase
 * `error` that isn't part of normal use. `place` finishes the sentence "Error while ...".
 *
 * Never throws. Wait for it, or the server can stop before it is sent.
 */
export async function report(error: unknown, place: string) {
  const { message, code } = describe(unpack(error));
  console.error(`Error while ${place}:`, code ?? '', message);
  try {
    // Not the signed-in client: it may be the thing that broke, and cookies are out of reach in some places.
    const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const sent = await supabase
      .rpc('report_error', {
        source: 'admin',
        place,
        message,
        code,
        test_build: isLocal(new URL(env.supabaseUrl).hostname),
      })
      .abortSignal(AbortSignal.timeout(5000));
    if (sent.error) console.error('Could not report that error', sent.error.message);
  } catch (failure) {
    // Reporting an error must never cause another one.
    console.error('Could not report that error', failure);
  }
}

/** A database error thrown by a page arrives as one line of JSON. Its `details` can hold what someone typed. */
function unpack(error: unknown): unknown {
  if (!(error instanceof Error) || !error.message.startsWith('{')) return error;
  try {
    const { message, code } = JSON.parse(error.message);
    return message ? { message, code } : error;
  } catch {
    return error;
  }
}
