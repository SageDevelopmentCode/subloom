import 'server-only';

import { anonymous, isTest } from '@/lib/supabase';
import { describe } from '@mobile/lib/errors';

/**
 * Tells the team in Discord that something broke. `place` finishes the sentence "Error while ...".
 * Never put the key from a link in it, or what someone answered.
 *
 * Never throws. Wait for it, or the server can stop before it is sent.
 */
export async function report(error: unknown, place: string) {
  const { message, code } = describe(error);
  console.error(`Error while ${place}:`, code ?? '', message);
  try {
    const sent = await anonymous()
      .rpc('report_error', { source: 'web', place, message, code, test_build: isTest() })
      .abortSignal(AbortSignal.timeout(5000));
    if (sent.error) console.error('Could not report that error', sent.error.message);
  } catch (failure) {
    // Reporting an error must never cause another one.
    console.error('Could not report that error', failure);
  }
}
