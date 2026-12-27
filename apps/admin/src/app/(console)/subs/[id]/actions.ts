'use server';

import { revalidatePath } from 'next/cache';

import { decideAt, sendAgainAt, type DecisionInput, type Desk } from '@/lib/decide';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';
import { MESSAGE_MAX, missingSubChecks, NOTE_MAX, SUB_REASONS } from '@/lib/review';
import { getSub, type SubDetail } from '@/lib/subs';

const SUBS: Desk<SubDetail> = {
  path: '/subs',
  thing: 'sub',
  reviews: 'sub_reviews',
  load: getSub,
  reasons: SUB_REASONS,
  missing: missingSubChecks,
  save: (supabase, sub, answer) => supabase.rpc('review_sub', { sub, ...answer }),
  letter: (sub, decision, message, before) => ({
    side: 'sub',
    decision,
    message,
    to: sub.person?.full_name ?? null,
    wasApproved: before === 'approved',
  }),
};

export async function decide(input: DecisionInput): Promise<string> {
  return decideAt(SUBS, input);
}

export async function sendAgain(id: string): Promise<string | null> {
  return sendAgainAt(SUBS, id);
}

export type Heard = { reference: string; seenEmail: string; outcome: 'good' | 'concern' | 'no_answer' | null; note: string };

/** Saves what a reference said. No outcome takes it back. Returns what went wrong. */
export async function recordReference(input: Heard): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const note = String(input.note).trim();
  if (note.length > NOTE_MAX) return 'That is too long. Make it shorter.';
  const { error } = await supabase.rpc('record_reference', {
    reference: String(input.reference),
    seen_email: String(input.seenEmail),
    outcome: input.outcome ?? undefined,
    note: note || undefined,
  });
  if (error?.hint === 'changed') return 'This reference changed since you opened it. Reload the page to see the new one.';
  if (error) {
    await report(error, 'saving what a reference said');
    return 'We could not save that. Try again.';
  }
  revalidatePath('/', 'layout');
  return null;
}

export type CredentialAnswer = { credential: string; decision: 'checked' | 'not_confirmed'; note: string };

/** Answers a card or certificate. The sub sees it the next time they open the app. */
export async function answerCredential(input: CredentialAnswer): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const note = String(input.note).trim();
  if (input.decision === 'not_confirmed' && !note) return 'Write what they should do.';
  if (note.length > MESSAGE_MAX) return 'That is too long. Make it shorter.';
  const { error } = await supabase.rpc('review_credential', {
    credential: String(input.credential),
    decision: input.decision,
    note: note || undefined,
  });
  if (error?.hint === 'changed') return 'They changed this since you opened it. Reload the page to see the new one.';
  if (error) {
    await report(error, 'answering a credential');
    return 'We could not save that. Try again.';
  }
  revalidatePath('/', 'layout');
  return null;
}

/** Takes a doubt or a concern off the to-do list. What they said stays. */
export async function settleVouch(answer: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('settle_vouch', { answer: String(answer) });
  if (error) {
    await report(error, 'marking an answer as dealt with');
    return 'We could not save that. Try again.';
  }
  revalidatePath('/', 'layout');
  return null;
}
