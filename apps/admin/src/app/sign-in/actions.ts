'use server';

import { redirect } from 'next/navigation';

import { report } from '@/lib/report';
import { getAccess } from '@/lib/require-admin';
import { createClient } from '@/lib/supabase/server';

export type SignInState = { step: 'email' | 'code'; email: string; problem: string | null };

const LATER = 'That was a lot of tries. Wait a minute, then try again.';
const BROKEN = 'Something went wrong on our side. Try again.';

async function explain(error: { status?: number; code?: string; message: string }): Promise<string> {
  if (error.status === 429) return LATER;
  await report(error, 'signing in to the team website');
  return BROKEN;
}

const digits = (form: FormData) => String(form.get('code') ?? '').replace(/\D/g, '');

/** Emails a code, then checks it. Ends on the authenticator page. */
export async function signIn(before: SignInState, form: FormData): Promise<SignInState> {
  const supabase = await createClient();

  if (before.step === 'email' || form.get('do') === 'again') {
    const email = String(form.get('email') ?? before.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { step: 'email', email, problem: 'Enter your email.' };
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    // An email without an account gets the same answer, so this page can't be used to find out who has one.
    if (error && error.code !== 'otp_disabled') return { ...before, email, problem: await explain(error) };
    return { step: 'code', email, problem: null };
  }

  const { data, error } = await supabase.auth.verifyOtp({ email: before.email, token: digits(form), type: 'email' });
  if (error) {
    const wrong = error.code === 'otp_expired' || error.status === 403 || error.status === 400;
    return { ...before, problem: wrong ? 'That code did not work. Check the newest email, or send a new code.' : await explain(error) };
  }

  const { data: row, error: failed } = await supabase.from('admins').select('user_id').eq('user_id', data.user!.id).maybeSingle();
  if (failed || !row) {
    if (failed) await report(failed, 'checking who is on the team');
    // Only this browser. Their phone stays signed in to the app.
    await supabase.auth.signOut({ scope: 'local' });
    return { step: 'email', email: before.email, problem: failed ? BROKEN : 'This email is not on the Subloom team.' };
  }
  redirect('/sign-in/authenticator');
}

export type Setup = { qr: string; secret: string } | { problem: string };

/** Starts pairing an authenticator app. Only for someone who doesn't have one yet. */
export async function startSetup(): Promise<Setup> {
  const access = await getAccess();
  if (access.state !== 'needs-authenticator') redirect('/sign-in');
  const { mfa } = access.supabase.auth;

  const factors = await mfa.listFactors();
  if (factors.error) return { problem: await explain(factors.error) };
  if (factors.data.totp.length > 0) redirect('/sign-in/authenticator');
  // Left over from an earlier try that was never finished.
  for (const factor of factors.data.all) await mfa.unenroll({ factorId: factor.id });

  const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Subloom team' });
  if (error) return { problem: await explain(error) };
  return { qr: data.totp.qr_code, secret: data.totp.secret };
}

/** The last step in. Works for a new authenticator and for one that is already paired. */
export async function checkAuthenticator(_before: string | null, form: FormData): Promise<string | null> {
  const access = await getAccess();
  if (access.state !== 'needs-authenticator') redirect('/sign-in');
  const { mfa } = access.supabase.auth;

  const factors = await mfa.listFactors();
  if (factors.error) return explain(factors.error);
  const factor = factors.data.totp[0] ?? factors.data.all.find((one) => one.factor_type === 'totp');
  if (!factor) return 'Scan the QR code first.';

  const { error } = await mfa.challengeAndVerify({ factorId: factor.id, code: digits(form) });
  if (error) {
    return error.code === 'mfa_verification_failed' || error.code === 'validation_failed'
      ? 'That code did not work. Wait for the next one, then try again.'
      : explain(error);
  }
  redirect('/');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in');
}
