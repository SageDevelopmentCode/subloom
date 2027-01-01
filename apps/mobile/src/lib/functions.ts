import { withAnswer } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** Runs one of our server functions. It answers with the same hints as the database, so `explain` can say what to do. */
export async function callFunction<T = unknown>(name: 'ask-for-vouch' | 'match-email' | 'ask-to-join' | 'delete-account' | 'lost-email', body: object = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  throw await withAnswer(error);
}
