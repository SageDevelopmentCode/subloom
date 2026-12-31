import 'server-only';

import { requireAdmin } from '@/lib/require-admin';

/** Our team paused someone for everyone. Not a sub on a break, and not a school pausing one sub on its bench. */
export type Pause = {
  id: string;
  side: 'school' | 'sub';
  at: string;
  /** False when a report did it before anyone read it. */
  by_team: boolean;
  report_id: string | null;
  decide_by: string;
  question: string | null;
  asked_at: string | null;
  /** Their side. */
  words: string | null;
  said_at: string | null;
  call_at: string | null;
  ended_at: string | null;
  ended_as: 'back' | 'off' | null;
  answer: string | null;
  /** How many booked days went to someone else. */
  off: number;
  /** They were at work when it started, and have not clocked out. */
  here: boolean;
};

export type Safety = {
  /** The one that goes on now, or the last one. */
  pause: Pause | null;
  pauses: number;
  asks: { id: string; kind: string; words: string | null; at: string }[];
  /** Someone we paused or took off who may be the same person. */
  alike: { why: 'paused' | 'off'; at: string; same: string[] }[];
  /** About them, never by them. */
  reports: { id: string; reason: string; at: string; open: boolean }[];
};

export type WaitingPerson = { kind: 'pause' | 'look_again' | 'not_me' | 'call'; since: string; decide_by: string | null; side: 'school' | 'sub'; page_id: string; name: string | null };

export async function getSafety(about: string): Promise<Safety> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('safety_of', { about });
  if (error) throw error;
  return data as Safety;
}
