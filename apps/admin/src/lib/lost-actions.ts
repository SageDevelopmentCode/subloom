'use server';

import { revalidatePath } from 'next/cache';

import { isId } from '@/lib/list';
import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

const FAILED = 'We could not save that. Nothing changed. Try again.';
/** Part of the work, so nobody needs to hear about it. */
const WORDS: Record<string, string> = {
  changed: 'This changed since you opened it. Reload the page to see the newest.',
  incomplete: 'Tick all three checks first.',
  team_email: 'This is someone on our team. Their email is changed by hand.',
  email_taken: 'That email has an account of its own by now. Call them, and agree on another one.',
  change_waiting: 'This account has a change of email waiting already.',
};

type Failure = { message: string; code?: string; hint?: string } | null;

async function done(error: Failure, place: string): Promise<string | null> {
  if (error?.hint && WORDS[error.hint]) return WORDS[error.hint];
  if (error) {
    await report(error, place);
    return FAILED;
  }
  revalidatePath('/', 'layout');
  return null;
}

export type Found = { id: string; name: string | null; side: 'school' | 'sub' | null; place: string | null; email: string; phone: string | null };

/** By name, email or phone number. Null when it did not work. */
export async function findAccounts(words: string): Promise<Found[] | null> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('find_accounts', { words: String(words).slice(0, 120) });
  if (error) {
    await report(error, 'finding an account');
    return null;
  }
  return data as Found[];
}

export async function pickAccount(request: string, person: string): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(request)) || !isId(String(person))) return FAILED;
  const { error } = await supabase.rpc('pick_account', { request, person });
  return done(error, 'picking the account of a lost email');
}

export type LostAnswer = { id: string; account: string | null; answer: 'yes' | 'no' | 'unreached'; how: 'phone' | 'video' | null; checks: string[] };

/** The database checks the ticks again. The email itself is changed a moment later, by our server function. */
export async function decideLostEmail({ id, account, answer, how, checks }: LostAnswer): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(id)) || (account !== null && !isId(String(account)))) return FAILED;
  // No account is an answer too: then there is none to change.
  const { error } = await supabase.rpc('decide_lost_email', { request: id, seen: account as string, answer: String(answer), how: how as string, checks: checks.map(String) });
  return done(error, 'deciding about a lost email');
}

export async function settleNotMe(change: string, answer: 'back' | 'keep'): Promise<string | null> {
  const { supabase } = await requireAdmin();
  if (!isId(String(change))) return FAILED;
  const { error } = await supabase.rpc('settle_not_me', { change, answer: String(answer) });
  return done(error, 'settling an email change that was not them');
}
