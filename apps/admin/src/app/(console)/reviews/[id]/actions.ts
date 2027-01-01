'use server';

import { revalidatePath } from 'next/cache';

import { isId } from '@/lib/list';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

const FAILED = 'We could not save that. Nothing changed. Try again.';
/** Part of the work, so nobody needs to hear about it. */
const WORDS: Record<string, string> = {
  changed: 'Someone answered this already. Reload the page to see it.',
  incomplete: 'Tick what is wrong in it, or say why it stays.',
};

/** The database checks the ticks again, and tells them. */
export async function decideReview(id: string, answer: 'removed' | 'stays', facts: string[], why: string | null): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id))) return FAILED;
  const { error } = await supabase.rpc('decide_review_ask', { ask: id, answer: String(answer), facts: facts.map(String), why: why === null ? undefined : String(why) });
  if (error?.hint && WORDS[error.hint]) return WORDS[error.hint];
  if (error) {
    await report(error, 'deciding about a review');
    return FAILED;
  }
  revalidatePath('/', 'layout');
  return null;
}
