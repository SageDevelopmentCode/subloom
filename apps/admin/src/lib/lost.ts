import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';

export type WaitingEmail =
  | { kind: 'lost'; id: string; name: string | null; since: string; decide_by: string; unreached: boolean; booked: string | null }
  /** Someone at the old email says the change was not them. */
  | { kind: 'not_me'; id: string; name: string; since: string; changed: boolean };

type Day = { starts_at: string; with: string } | null;

/** What we know about whoever owns the account, and what only they can tell us. */
export type Account = {
  id: string;
  name: string | null;
  side: 'school' | 'sub' | null;
  page_id: string | null;
  place: string | null;
  status: string | null;
  email: string;
  phone: string | null;
  zone: string;
  /** The number before this one, when it changed in the last 30 days. */
  phone_before: { phone: string | null; at: string } | null;
  /** It changed in the last 30 days. */
  email_before: { email: string; at: string } | null;
  joined_at: string;
  last_sign_in: string | null;
  paused: boolean;
  on_team: boolean;
  bench: string[];
  last_day: Day;
  next_day: Day;
};

export type LostEmail = {
  id: string;
  sent_at: string;
  decide_by: string;
  new_email: string;
  old_email: string | null;
  old_phone: string | null;
  /** They asked from a phone that is still signed in to this account. */
  signed_in: boolean;
  unreached_at: string | null;
  decided_at: string | null;
  answer: 'yes' | 'no' | null;
  how: 'phone' | 'video' | null;
  checks: string[] | null;
  photos: { id_front?: string; selfie?: string };
  account: Account | null;
  change: { id: string; change_at: string; changed_at: string | null; not_me_at: string | null; settled_as: string | null } | null;
  earlier: { id: string; at: string; answer: 'yes' | 'no' | null }[];
};

export type NotMe = {
  id: string;
  lost_id: string | null;
  made_at: string;
  changed_at: string | null;
  not_me_at: string | null;
  back_at: string | null;
  settled_at: string | null;
  settled_as: string | null;
  old_email: string;
  new_email: string;
  account: Account;
};

export async function getLostEmail(id: string): Promise<LostEmail | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_lost_email', { request: id });
  if (error) throw error;
  return data as LostEmail | null;
}

export async function getNotMe(id: string): Promise<NotMe | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_not_me', { change: id });
  if (error) throw error;
  return data as NotMe | null;
}
