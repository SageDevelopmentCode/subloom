import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';
import type { Pause } from '@/lib/safety';

type Side = 'school' | 'sub';

export type WaitingReport = {
  id: string;
  side: Side;
  reason: string;
  danger: boolean;
  created_at: string;
  read_at: string | null;
  decide_by: string;
  /** Someone is paused because of it. */
  pauses: boolean;
  school: string | null;
  sub: string | null;
};

/** A report about a chat, with the chat. The database gives a chat to the team only through one of these. */
export type Report = {
  id: string;
  /** Who told us. The other side never hears about it. */
  side: Side;
  reason: string;
  /** "Someone is in danger now." */
  danger: boolean;
  note: string | null;
  /** What they added later. */
  notes: { id: string; body: string; at: string }[];
  created_at: string;
  handled_at: string | null;
  read_at: string | null;
  read_by: string;
  decide_by: string;
  checks: string[];
  answer: string | null;
  /** The day they were on. */
  day: { id: string; day: string; starts_at: string; ends_at: string; zone: string } | null;
  /** Of the one it is about. */
  pause: Pause | null;
  /** About the same one, or between the same two. `back` is one the other way. */
  others: { id: string; reason: string; at: string; open: boolean; back: boolean }[];
  status: string;
  ended_by: Side | 'team' | null;
  invited_at: string;
  invite: string;
  school: { id: string; name: string | null; person: string | null; phone: string | null; status: string };
  sub: { id: string; name: string | null; phone: string | null; status: string };
  messages: { id: string; side: Side; body: string; at: string }[];
};

export async function getReport(id: string): Promise<Report | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_report', { report: id });
  if (error) throw error;
  return data as Report | null;
}
