import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';

type Side = 'school' | 'sub';

export type WaitingReport = { id: string; side: Side; reason: string; created_at: string; school: string | null; sub: string | null };

/** A report about a chat, with the chat. The database gives a chat to the team only through one of these. */
export type Report = {
  id: string;
  /** Who told us. The other side never hears about it. */
  side: Side;
  reason: string;
  note: string | null;
  created_at: string;
  handled_at: string | null;
  status: string;
  ended_by: Side | 'team' | null;
  invited_at: string;
  invite: string;
  school: { id: string; name: string | null; person: string | null; phone: string | null };
  sub: { id: string; name: string | null; phone: string | null };
  messages: { id: string; side: Side; body: string; at: string }[];
};

export async function getReport(id: string): Promise<Report | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_report', { report: id });
  if (error) throw error;
  return data as Report | null;
}
