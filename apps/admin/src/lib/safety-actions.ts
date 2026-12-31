'use server';

import { revalidatePath } from 'next/cache';

import { sendAgainAt } from '@/lib/decide';
import { SCHOOLS, SUBS } from '@/lib/desks';
import { isId } from '@/lib/list';
import { report } from '@/lib/report';
import { getReport } from '@/lib/reports';
import { requireAdmin } from '@/lib/require-admin';
import { MESSAGE_MAX, type ReportDecision } from '@/lib/review';

const FAILED = 'We could not save that. Nothing was sent. Try again.';
const CHANGED = 'This changed since you opened it. Reload the page to see the newest.';
const TOO_LONG = 'That is too long. Make it shorter.';

type Failure = { message: string; code?: string; hint?: string } | null;

/** What went wrong in words, or null after everything is saved. */
async function done(error: Failure, place: string): Promise<string | null> {
  if (error?.hint === 'changed') return CHANGED;
  if (error) {
    await report(error, place);
    return FAILED;
  }
  revalidatePath('/', 'layout');
  return null;
}

/** Whoever sent it sees that someone has read it. The page calls this once it is really open. */
export async function markRead(id: string): Promise<void> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id))) return;
  const { error } = await supabase.rpc('read_report', { report: id });
  if (error) await report(error, 'marking a report as read');
}

export type ReportAnswer = { id: string; decision: ReportDecision; checks: string[]; toSender: string; toOther: string };

export async function decideReport(input: ReportAnswer): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const [toSender, toOther] = [String(input.toSender).trim(), String(input.toOther).trim()];
  if (!isId(String(input.id))) return FAILED;
  if (toSender.length > MESSAGE_MAX || toOther.length > MESSAGE_MAX) return TOO_LONG;
  if (input.decision === 'off' && !toOther) return 'Write what they should know.';
  const { data: review, error } = await supabase.rpc('decide_report', {
    report: input.id,
    decision: String(input.decision),
    checks: input.checks.map(String),
    to_sender: toSender || undefined,
    to_other: toOther || undefined,
  });
  const problem = await done(error, 'deciding about a report');
  if (problem || !review) return problem;
  // Taking someone off sends the same email as on their own page. If it fails, that page says so and can send it again.
  const about = await getReport(input.id);
  if (about) await (about.side === 'school' ? sendAgainAt(SUBS, about.sub.id) : sendAgainAt(SCHOOLS, about.school.id));
  return null;
}

/** For everyone at once, until we let them back or take them off. */
export async function pausePerson(about: string, words: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const said = String(words).trim();
  if (said.length > MESSAGE_MAX) return TOO_LONG;
  const { error } = await supabase.rpc('start_pause', { about: String(about), words: said || undefined });
  return done(error, 'pausing someone');
}

export async function tellPaused(pause: string, words: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const said = String(words).trim();
  if (!said) return 'Write something first.';
  if (said.length > MESSAGE_MAX) return TOO_LONG;
  const { error } = await supabase.rpc('tell_paused', { pause: String(pause), words: said });
  return done(error, 'writing to someone who is paused');
}

export async function endPause(pause: string, words: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const said = String(words).trim();
  if (said.length > MESSAGE_MAX) return TOO_LONG;
  const { error } = await supabase.rpc('end_pause', { pause: String(pause), words: said || undefined });
  return done(error, 'ending a pause');
}

export async function settleAsk(ask: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('settle_ask', { ask: String(ask) });
  return done(error, 'marking a question as dealt with');
}
