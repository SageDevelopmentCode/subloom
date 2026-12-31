import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';

export type PayKind = 'hours' | 'amount' | 'not_paid' | 'other';
export type WaitingPay = { id: string; kind: PayKind; since: string; school: string; sub: string; answer: 'paid' | 'reply' | 'team' | null };

export type PayAnswer = 'paid' | 'owed' | 'hours' | 'close';

/** Something a sub says about the pay for one day, with what each side said and what was paid. Amounts are in cents. */
export type PayQuestion = {
  id: string;
  kind: PayKind;
  words: string | null;
  got_cents: number | null;
  real_in: string | null;
  real_out: string | null;
  made_at: string;
  school_answer: WaitingPay['answer'];
  school_words: string | null;
  school_at: string | null;
  ended_at: string | null;
  ended_by: 'school' | 'sub' | 'team' | null;
  settled: PayAnswer | null;
  /** Pay for hours at work, or for a day the school cancelled with less than 24 hours to go. */
  why: 'worked' | 'short_notice';
  day: string;
  /** Times are said on the clock of the school. */
  zone: string;
  came_in: string;
  went_out: string;
  rate: number;
  cents: number;
  paid_cents: number;
  /** The booked day is still there and was worked, so its hours can change. */
  has_day: boolean;
  checking: boolean;
  payments: { id: string; cents: number; said_cents: number; how: 'cash' | 'check' | 'app' | 'payroll' | null; paid_on: string; marked_at: string; status: 'marked' | 'got' | 'closed' | 'missing' | 'undone' }[];
  /** Without an id, they deleted their account. */
  school: { id: string | null; name: string; person: string | null; phone: string | null };
  sub: { id: string | null; name: string; phone: string | null };
};

export async function getPayQuestion(id: string): Promise<PayQuestion | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_pay_problem', { problem: id });
  if (error) throw error;
  return data as PayQuestion | null;
}
