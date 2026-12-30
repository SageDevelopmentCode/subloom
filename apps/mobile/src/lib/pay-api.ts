import type { How, Pay, ProblemKind } from '@/lib/pay';
import { supabase } from '@/lib/supabase';

/** What is open, and what was paid in a year. This year when it is left out. */
export async function fetchPay(year?: number): Promise<Pay> {
  const { data, error } = await supabase.rpc('my_pay', { year });
  if (error) throw error;
  return data as unknown as Pay;
}

// For a school ---------------------------------------------------------------------------------------

/** `batch` is made on this phone, so sending it twice changes nothing. `total` is what the screen said. */
export async function markPaid(batch: string, days: readonly string[], how: How, paidOn: string, total: number) {
  const { error } = await supabase.rpc('mark_paid', { batch, days: [...days], how, paid_on: paidOn, total });
  if (error) throw error;
}

export async function undoPaid(batch: string) {
  const { error } = await supabase.rpc('undo_paid', { batch });
  if (error) throw error;
}

export async function answerPayProblem(problem: string, answer: 'use_hours' | 'paid' | 'reply' | 'team', words = '') {
  const { error } = await supabase.rpc('answer_pay_problem', { problem, answer, words });
  if (error) throw error;
}

// For a sub ------------------------------------------------------------------------------------------

/** Yes, or a few more days. */
export async function answerPaid(batch: string, got: boolean) {
  const { error } = await supabase.rpc('answer_paid', { batch, got });
  if (error) throw error;
}

/** The school deleted its account, so nobody else can say it. */
export async function gotPaidAnyway(pay: string) {
  const { error } = await supabase.rpc('got_paid_anyway', { pay });
  if (error) throw error;
}

export type PayTrouble = { kind: ProblemKind; words: string; got?: number; hours?: { from: string; to: string } };

export async function tellPayProblem(pay: string, { kind, words, got, hours }: PayTrouble) {
  const { error } = await supabase.rpc('tell_pay_problem', { pay, kind, words, got_cents: got, real_in: hours?.from, real_out: hours?.to });
  if (error) throw error;
}

export async function payIsFixed(problem: string) {
  const { error } = await supabase.rpc('pay_is_fixed', { problem });
  if (error) throw error;
}
