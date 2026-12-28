import { supabase } from '@/lib/supabase';

/** Runs one of our server functions. It answers with the same hints as the database, so `explain` can say what to do. */
export async function callFunction(name: 'ask-for-vouch' | 'match-email', body: object) {
  const { error } = await supabase.functions.invoke(name, { body });
  if (!error) return;
  const answer: unknown = error.context;
  if (answer instanceof Response) {
    // eslint-disable-next-line no-restricted-syntax -- An answer without a hint is still thrown below.
    const { hint } = await answer.json().catch(() => ({}));
    throw Object.assign(error, { status: answer.status, hint });
  }
  throw error;
}
