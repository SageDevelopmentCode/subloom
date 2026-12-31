import type { AskKind, Report, ReportReason, TeamAsk, TeamPause } from '@/lib/safety';
import { supabase } from '@/lib/supabase';

type NewReport = { id: string; match: string; shift?: string; reason: ReportReason; danger: boolean; note: string; andEnd: boolean };

/** Goes to the team. The other side is never told. The id is made on this phone, so sending it twice is still one. */
export async function sendReport({ id, match, shift, reason, danger, note, andEnd }: NewReport) {
  const { error } = await supabase.rpc('send_report', { id, match, shift, reason, danger, note: note.trim() || undefined, and_end: andEnd });
  if (error) throw error;
}

export async function addToReport(id: string, report: string, words: string) {
  const { error } = await supabase.rpc('add_to_report', { id, report, words: words.trim() });
  if (error) throw error;
}

/** What they told us that is still open, and what we answered in the last 30 days. */
export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await supabase.rpc('my_reports');
  if (error) throw error;
  return data as unknown as Report[];
}

export async function fetchPause(): Promise<TeamPause | null> {
  const { data, error } = await supabase.rpc('my_pause');
  if (error) throw error;
  return data as unknown as TeamPause | null;
}

export async function tellSide(words: string) {
  const { error } = await supabase.rpc('tell_side', { words: words.trim() });
  if (error) throw error;
}

export async function askForCall() {
  const { error } = await supabase.rpc('ask_for_call');
  if (error) throw error;
}

export async function askTeam(kind: AskKind, words = '') {
  const { error } = await supabase.rpc('ask_team', { kind, words: words.trim() || undefined });
  if (error) throw error;
}

export async function fetchAsks(): Promise<TeamAsk[]> {
  const { data, error } = await supabase.rpc('my_asks');
  if (error) throw error;
  return data as unknown as TeamAsk[];
}
