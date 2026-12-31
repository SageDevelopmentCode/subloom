import 'server-only';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { sendDecision } from '@/lib/email';
import type { Letter } from '@/lib/email-text';
import { emailsOff } from '@/lib/env';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';
import { EMAILS_OFF, MESSAGE_MAX, NOTE_MAX, type Check, type Decision, type Reason } from '@/lib/review';

export type DecisionInput = {
  id: string;
  /** Exactly as the page loaded it, so a sign-up sent again meanwhile is not decided on by mistake. */
  submittedAt: string;
  decision: Decision;
  reasons: string[];
  checks: string[];
  message: string;
  privateNote: string;
};

type Review = { id: string; decision: string; message: string | null; reasons: string[]; emailed_at: string | null };
type SignUp = { id: string; status: string; email: string | null; reviews: Review[] };
type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
type Failure = { message: string; code?: string; hint?: string };

/** What differs between answering a school and answering a sub. */
export type Desk<T extends SignUp> = {
  path: '/schools' | '/subs';
  thing: 'school' | 'sub';
  reviews: 'school_reviews' | 'sub_reviews';
  load: (id: string) => Promise<T | null>;
  reasons: readonly Reason[];
  missing: (signUp: T, checks: string[]) => Check[];
  save: (
    supabase: Client,
    id: string,
    answer: {
      seen_submitted_at: string;
      decision: Decision;
      message?: string;
      reasons: string[];
      checks: string[];
      private_note?: string;
    }
  ) => PromiseLike<{ data: string | null; error: Failure | null }>;
  letter: (signUp: T, decision: Decision, message: string | null, before: string | undefined) => Letter;
};

const changed = (thing: string) => `This ${thing} changed since you opened it. Reload the page to see the newest answers.`;

/** Saves the answer, then emails them. Returns what went wrong, or opens the result. */
export async function decideAt<T extends SignUp>(desk: Desk<T>, input: DecisionInput): Promise<string> {
  const { supabase } = await requireAdmin();
  const signUp = await desk.load(String(input.id));
  if (!signUp) return changed(desk.thing);

  const message = String(input.message).trim();
  const privateNote = String(input.privateNote).trim();
  const checks = input.checks.map(String);
  const reasons = desk.reasons.map((reason) => reason.id).filter((id) => input.reasons.includes(id));
  if (input.decision === 'approved' && desk.missing(signUp, checks).length > 0) return 'Tick everything that matches first.';
  if (input.decision !== 'approved' && !message) return 'Write what they should know.';
  if (message.length > MESSAGE_MAX || privateNote.length > NOTE_MAX) return 'That is too long. Make it shorter.';

  const { data: reviewId, error } = await desk.save(supabase, signUp.id, {
    seen_submitted_at: input.submittedAt,
    decision: input.decision,
    message: input.decision === 'approved' ? undefined : message,
    reasons,
    checks,
    private_note: privateNote || undefined,
  });
  if (error || !reviewId) {
    if (error?.hint === 'changed') return changed(desk.thing);
    await report(error ?? new Error('No review came back.'), 'saving a decision');
    return 'We could not save that. Nothing was sent. Try again.';
  }

  const letter = desk.letter(signUp, input.decision, input.decision === 'approved' ? null : message, signUp.reviews[0]?.decision);
  await email(desk, signUp, reviewId, letter);
  revalidatePath('/', 'layout');
  redirect(`${desk.path}/${signUp.id}?done=1`);
}

/** For when the answer was saved but the email service was down. */
export async function sendAgainAt<T extends SignUp>(desk: Desk<T>, id: string): Promise<string | null> {
  await requireAdmin();
  const signUp = await desk.load(String(id));
  const latest = signUp?.reviews[0];
  // Only the newest answer still holds.
  if (!signUp || !latest || latest.emailed_at || latest.decision !== signUp.status) return changed(desk.thing);
  // 'safety' is only for someone who was approved.
  const before = latest.reasons.includes('safety') ? 'approved' : signUp.reviews[1]?.decision;
  const letter = desk.letter(signUp, latest.decision as Decision, latest.message, before);
  const sent = await email(desk, signUp, latest.id, letter);
  revalidatePath('/', 'layout');
  if (sent) return null;
  return emailsOff() ? EMAILS_OFF : 'The email still did not go. Check the SMTP settings, then try again.';
}

/** The answer is already saved, so a failure here is shown on the page instead of undoing it. */
async function email<T extends SignUp>(desk: Desk<T>, signUp: T, reviewId: string, letter: Letter) {
  try {
    if (!signUp.email) throw new Error(`This ${desk.thing} has no email address.`);
    await sendDecision(signUp.email, letter);
  } catch (error) {
    // Having no email service yet is a setting. The page already says so.
    if (!emailsOff()) await report(error, 'emailing a decision');
    return false;
  }
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from(desk.reviews).update({ emailed_at: new Date().toISOString() }).eq('id', reviewId);
  if (error) await report(error, 'noting that a decision was emailed');
  return true;
}
