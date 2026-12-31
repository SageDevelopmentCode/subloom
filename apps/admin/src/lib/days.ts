import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';

export type DisputeKind = 'hours' | 'cancel' | 'no_show';
export type WaitingDispute = { id: string; kind: DisputeKind; since: string; school: string | null; sub: string | null };

/** A booked day the school and the sub see differently, with what each of them said. */
export type Dispute = {
  id: string;
  kind: DisputeKind;
  open: boolean;
  day: string;
  starts_at: string;
  ends_at: string;
  /** Times are said on the clock of the school. */
  zone: string;
  since: string;
  settled: 'school' | 'sub' | null;
  /** When the sub cancelled, or the school said nobody came. */
  made_at: string | null;
  /** Why they cancelled. Only the team sees it. */
  reason: 'sick' | 'family' | 'travel' | 'other' | null;
  answer: 'was_there' | 'told_first' | 'they_cancelled' | 'right' | null;
  sub_words: string | null;
  school_words: string | null;
  sub_in: string | null;
  sub_out: string | null;
  in_by: 'sub' | 'school' | null;
  fixed: boolean;
  said_in: string | null;
  said_out: string | null;
  school: { id: string; name: string | null; person: string | null; phone: string | null };
  sub: { id: string; name: string | null; phone: string | null };
};

export async function getDispute(id: string): Promise<Dispute | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_dispute', { dispute: id });
  if (error) throw error;
  return data as Dispute | null;
}

/** How the booked days of a school or a sub went, only in numbers. */
export type DayRecord = { covered: number; late_cancels: number; no_shows: number; stars: number | null; reviews: number };
/** A school's own, too. Only our team sees these two. */
export type SchoolRecord = DayRecord & {
  /** Days it cancelled less than 24 hours before, not counting closed days. */
  cancelled_late: number;
  closed_days: number;
};
