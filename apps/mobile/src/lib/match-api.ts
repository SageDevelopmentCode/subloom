import type { Message } from '@/lib/chat';
import { callFunction } from '@/lib/functions';
import type { HireStep, Match, Reason } from '@/lib/match';
import type { SubView } from '@/lib/school-view';
import type { MeetingKind } from '@/lib/steps';
import { supabase } from '@/lib/supabase';
import type { Day } from '@/lib/week';

/** Everything the signed-in school or sub has going, and what ended in the last 30 days. */
export async function fetchMatches(): Promise<Match[]> {
  const { data, error } = await supabase.rpc('my_matches');
  if (error) throw error;
  return data as unknown as Match[];
}

type Invite = { days: readonly Day[]; reasons: readonly Reason[]; message: string };

/** Returns the id of the new match. The rate goes along, so nobody is invited for less than they ask for now. */
export async function sendInvite(sub: SubView, { days, reasons, message }: Invite): Promise<string> {
  const { data, error } = await supabase.rpc('send_invite', {
    sub: sub.id,
    days: [...days],
    reasons: [...reasons],
    message: message.trim(),
    seen_rate: sub.rate,
  });
  if (error) throw error;
  return data;
}

export async function answerInvite(match: string, yes: boolean) {
  const { error } = await supabase.rpc('answer_invite', { match, yes });
  if (error) throw error;
}

/** A school takes an invite back, or either side stops. */
export async function endMatch(match: string) {
  const { error } = await supabase.rpc('end_match', { match });
  if (error) throw error;
}

export async function seeMatch(match: string) {
  const { error } = await supabase.rpc('see_match', { match });
  if (error) throw error;
}

/** Tells the other side by email. The server sends each one once, however often this is called. */
export async function emailMatch(match: string, kind: 'invite' | 'answer' | 'news') {
  await callFunction('match-email', { match_id: match, kind });
}

// Chat -----------------------------------------------------------------------------------------

/** The newest 50, or the 50 before one of them. Oldest first. */
export async function fetchMessages(match: string, before?: number): Promise<Message[]> {
  const { data, error } = await supabase.rpc('read_messages', { match, before });
  if (error) throw error;
  return data as unknown as Message[];
}

/** The id is made on this phone, so sending the same one again never doubles it. */
export async function sendMessage(match: string, id: string, body: string) {
  const { error } = await supabase.rpc('send_message', { id, match, body });
  if (error) throw error;
}

export type ReportReason = 'unsafe' | 'rude' | 'money' | 'fake' | 'other';

/** Goes to the team. The other side is never told. */
export async function reportMatch(match: string, reason: ReportReason, note: string, andEnd: boolean) {
  const { error } = await supabase.rpc('report_match', { match, reason, note: note.trim() || undefined, and_end: andEnd });
  if (error) throw error;
}

// The steps to the bench. Each one checks on the server that the step before it is done. ----------

/** Sends times to pick from, in place of any that were offered before. */
export async function offerTimes(match: string, kind: MeetingKind, times: readonly string[], link?: string) {
  const { error } = await supabase.rpc('offer_times', { match, kind, times: [...times], link });
  if (error) throw error;
}

export async function pickTime(match: string, kind: MeetingKind, picked: string) {
  const { error } = await supabase.rpc('pick_time', { match, kind, picked });
  if (error) throw error;
}

/** None of them work, or not after all. */
export async function refuseTimes(match: string, kind: MeetingKind) {
  const { error } = await supabase.rpc('refuse_times', { match, kind });
  if (error) throw error;
}

/** The school says it happened, or skips a visit. */
export async function finishTime(match: string, kind: MeetingKind, skipped = false) {
  const { error } = await supabase.rpc('finish_time', { match, kind, skipped });
  if (error) throw error;
}

export async function orderCheck(match: string) {
  const { error } = await supabase.rpc('order_check', { match });
  if (error) throw error;
}

export async function saveCheck(match: string, company: string, finishedOn: string) {
  const { error } = await supabase.rpc('save_check', { match, company: company.trim(), finished_on: finishedOn });
  if (error) throw error;
}

export async function setHireStep(match: string, step: HireStep, done: boolean) {
  const { error } = await supabase.rpc('set_hire_step', { match, step, done });
  if (error) throw error;
}

export async function joinBench(match: string) {
  const { error } = await supabase.rpc('join_bench', { match });
  if (error) throw error;
}
