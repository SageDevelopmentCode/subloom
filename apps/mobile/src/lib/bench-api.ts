import { callFunction } from '@/lib/functions';
import type { Knows } from '@/lib/known';
import { supabase } from '@/lib/supabase';
import type { Day } from '@/lib/week';

// What a school does with its bench. The database checks that it is their own every time. ---------

/** They stay on the bench and are not asked until this is taken back. The sub is never told. */
export async function pauseSub(match: string, paused: boolean) {
  const { error } = await supabase.rpc('pause_sub', { match, paused });
  if (error) throw error;
}

/** Only for the school itself. An empty one is no note. */
export async function saveNote(match: string, note: string) {
  const { error } = await supabase.rpc('save_note', { match, note: note.trim() });
  if (error) throw error;
}

/** Who to ask first, for the days that changed. */
export async function setCallOrder(orders: Partial<Record<Day, string[]>>) {
  const { error } = await supabase.rpc('set_call_order', { orders });
  if (error) throw error;
}

type Details = { kid_count: string; age_min: number; age_max: number; teaching_styles: string[] };

/** The name and the address stay as our team checked them. */
export async function saveSchoolDetails(details: Details) {
  const { error } = await supabase.rpc('save_school_details', details);
  if (error) throw error;
}

// People the school knows already ----------------------------------------------------------------

/** Someone a school asked by email. It stays here until they say yes. */
export type KnownInvite = {
  id: string;
  name: string;
  email: string;
  knows: Knows;
  created_at: string;
  expires_at: string;
  /** Null when the email did not go out. */
  emailed_at: string | null;
  reminded_at: string | null;
};

export async function fetchKnownInvites(): Promise<KnownInvite[]> {
  const { data, error } = await supabase.rpc('my_known_invites');
  if (error) throw error;
  return data as unknown as KnownInvite[];
}

type Asking = { name: string; email: string; knows: Knows; check: { company: string; finishedOn: string } | null };

/** Emails them. Trying again after a failed email never makes a second invite. */
export async function askToJoin({ name, email, knows, check }: Asking) {
  await callFunction('ask-to-join', { name: name.trim(), email: email.trim(), knows, company: check?.company.trim(), finished_on: check?.finishedOn });
}

/** The one reminder, after three days. Also for an email that did not go out the first time. */
export async function emailAgain(invite: string) {
  await callFunction('ask-to-join', { invite_id: invite });
}

export async function takeBackInvite(invite: string) {
  const { error } = await supabase.rpc('take_back_known_invite', { invite });
  if (error) throw error;
}

/** Everything they have here, for good. */
export async function deleteAccount() {
  await callFunction('delete-account');
}
