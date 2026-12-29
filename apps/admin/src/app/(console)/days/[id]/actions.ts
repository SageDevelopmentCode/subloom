'use server';

import { revalidatePath } from 'next/cache';

import { isId } from '@/lib/list';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

/** Decides for one side. Both hear about it, and it leaves the to-do list. */
export async function settleDay(id: string, side: 'school' | 'sub'): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id)) || !['school', 'sub'].includes(side)) return 'We could not save that. Try again.';
  const { error } = await supabase.rpc('settle_dispute', { dispute: id, side });
  if (error) {
    await report(error, 'settling a day two people see differently');
    return 'We could not save that. Try again.';
  }
  revalidatePath('/', 'layout');
  return null;
}
