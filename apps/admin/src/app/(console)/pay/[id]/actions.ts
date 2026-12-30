'use server';

import { revalidatePath } from 'next/cache';

import { isId } from '@/lib/list';
import type { PayAnswer } from '@/lib/pay';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

const FAILED = 'We could not save that. Try again.';

/** Decides how a pay problem ends. Both hear about it, and it leaves the to-do list. */
export async function settlePay(id: string, answer: PayAnswer, hours: { from: string | null; to: string | null } | null): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id)) || !['paid', 'owed', 'hours', 'close'].includes(answer)) return FAILED;
  if (answer === 'hours' && (!hours?.from || !hours.to)) return 'Fill in both times.';
  const { error } = await supabase.rpc('settle_pay_problem', { problem: id, answer, came_in: hours?.from ?? undefined, went_out: hours?.to ?? undefined });
  if (error) {
    // The times they typed. Nothing is broken.
    if (error.hint === 'times_odd') return 'Those times do not fit the booked day.';
    await report(error, 'settling a pay problem');
    return FAILED;
  }
  revalidatePath('/', 'layout');
  return null;
}
