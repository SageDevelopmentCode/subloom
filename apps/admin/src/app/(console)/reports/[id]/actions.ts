'use server';

import { revalidatePath } from 'next/cache';

import { isId } from '@/lib/list';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

/** Takes a report off the to-do list. It stays readable at its link. */
export async function settleReport(id: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id))) return 'We could not save that. Try again.';
  const { error } = await supabase.rpc('settle_report', { report: id });
  if (error) {
    await report(error, 'marking a report as dealt with');
    return 'We could not save that. Try again.';
  }
  revalidatePath('/', 'layout');
  return null;
}
