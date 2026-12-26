'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { sendDecision } from '@/lib/email';
import { emailsOff } from '@/lib/env';
import { requireAdmin } from '@/lib/require-admin';
import { EMAILS_OFF, MESSAGE_MAX, missingChecks, NOTE_MAX, REASONS, type Decision } from '@/lib/review';
import { getSchool, type SchoolDetail } from '@/lib/schools';

export type DecisionInput = {
  schoolId: string;
  /** Exactly as the page loaded it, so a school sent again meanwhile is not decided on by mistake. */
  submittedAt: string;
  decision: Decision;
  reasons: string[];
  checks: string[];
  message: string;
  privateNote: string;
};

const CHANGED = 'This school changed since you opened it. Reload the page to see the newest answers.';

/** Saves the answer, then emails the owner. Returns what went wrong, or opens the result. */
export async function decide(input: DecisionInput): Promise<string> {
  const { supabase } = await requireAdmin();
  const school = await getSchool(String(input.schoolId));
  if (!school) return CHANGED;

  const message = String(input.message).trim();
  const privateNote = String(input.privateNote).trim();
  const checks = input.checks.map(String);
  const reasons = REASONS.map((reason) => reason.id).filter((id) => input.reasons.includes(id));
  if (input.decision === 'approved' && missingChecks(school, checks).length > 0) return 'Tick everything that matches first.';
  if (input.decision !== 'approved' && !message) return 'Write what the owner should know.';
  if (message.length > MESSAGE_MAX || privateNote.length > NOTE_MAX) return 'That is too long. Make it shorter.';

  const { data: reviewId, error } = await supabase.rpc('review_school', {
    school: school.id,
    seen_submitted_at: input.submittedAt,
    decision: input.decision,
    message: input.decision === 'approved' ? undefined : message,
    reasons,
    checks,
    private_note: privateNote || undefined,
  });
  if (error) {
    if (error.hint === 'changed') return CHANGED;
    console.error('Could not save a decision', error.code, error.message);
    return 'We could not save that. Nothing was sent. Try again.';
  }

  await email(school, { id: reviewId, decision: input.decision, message: input.decision === 'approved' ? null : message });
  revalidatePath('/', 'layout');
  redirect(`/schools/${school.id}?done=1`);
}

/** For when the answer was saved but the email service was down. */
export async function sendAgain(schoolId: string): Promise<string | null> {
  await requireAdmin();
  const school = await getSchool(String(schoolId));
  const latest = school?.reviews[0];
  // Only the newest answer still holds.
  if (!school || !latest || latest.emailed_at || latest.decision !== school.status) return CHANGED;
  const sent = await email(school, { id: latest.id, decision: latest.decision as Decision, message: latest.message });
  revalidatePath('/', 'layout');
  if (sent) return null;
  return emailsOff() ? EMAILS_OFF : 'The email still did not go. Check the SMTP settings, then try again.';
}

/** The answer is already saved, so a failure here is shown on the page instead of undoing it. */
async function email(school: SchoolDetail, review: { id: string; decision: Decision; message: string | null }) {
  try {
    if (!school.email) throw new Error('This owner has no email address.');
    await sendDecision(school.email, {
      decision: review.decision,
      school: school.name ?? 'your school',
      owner: school.owner?.full_name ?? null,
      message: review.message,
    });
  } catch (error) {
    console.error('Could not email a decision', error instanceof Error ? error.message : error);
    return false;
  }
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from('school_reviews').update({ emailed_at: new Date().toISOString() }).eq('id', review.id);
  if (error) console.error('Emailed, but could not note it', error.message);
  return true;
}
