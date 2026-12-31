import type { Account, School, Sub } from '@/lib/account';
import { fetchPause } from '@/lib/safety-api';
import { supabase } from '@/lib/supabase';
import type { TablesInsert, TablesUpdate } from '@/types/database.types';

/** Null when the person no longer has an account. */
export async function fetchAccount(userId: string): Promise<Account | null> {
  const [profile, school, sub] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('schools')
      .select('*, documents:school_documents(*)')
      .eq('owner_id', userId)
      .maybeSingle(),
    supabase
      .from('subs')
      .select('*, documents:sub_documents(*), references:sub_references(*)')
      .eq('user_id', userId)
      .order('position', { referencedTable: 'references' })
      .maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (school.error) throw school.error;
  if (sub.error) throw sub.error;
  if (!profile.data) return null;

  const approved = (school.data ?? sub.data)?.status === 'approved';
  const [{ places, credentials, days }, pause] = await Promise.all([fetchSubProfile(sub.data), approved ? fetchPause() : null]);
  const { documents: papers = [], ...schoolRow } = school.data ?? {};
  const { documents: photos = [], references = [], ...subRow } = sub.data ?? {};
  return {
    profile: profile.data,
    school: school.data && (schoolRow as School),
    sub: sub.data && (subRow as Sub),
    references,
    places,
    credentials,
    days,
    documents: profile.data.role === 'sub' ? photos : papers,
    pause,
  };
}

/** What a sub adds once they are approved. Asked for apart from the rest, so a sign-up never waits for it. */
async function fetchSubProfile(sub: Sub | null): Promise<Pick<Account, 'places' | 'credentials' | 'days'>> {
  if (sub?.status !== 'approved') return { places: [], credentials: [], days: [] };
  const { data, error } = await supabase
    .from('subs')
    .select('places:sub_places(*, vouch:sub_vouches(*)), credentials:sub_credentials(*), days:sub_days(*)')
    .eq('id', sub.id)
    .order('created_at', { referencedTable: 'places' })
    .order('created_at', { referencedTable: 'credentials' })
    .single();
  if (error) throw error;
  return data;
}

export async function saveProfile(userId: string, patch: TablesUpdate<'profiles'>) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  if (error) throw error;
}

type SchoolAnswers = Omit<TablesInsert<'schools'>, 'id' | 'owner_id' | 'status'>;

/** Saves part of the sign-up. The first save creates the school. */
export async function saveSchool(account: Account, answers: SchoolAnswers) {
  const { error } = account.school
    ? await supabase.from('schools').update(answers).eq('id', account.school.id)
    : await supabase.from('schools').insert(answers);
  if (error) throw error;
}

/** Sends the school to the team, or takes it back to change something. */
export async function moveSchool(school: School, status: 'in_review' | 'draft') {
  const { error } = await supabase.from('schools').update({ status }).eq('id', school.id);
  if (error) throw error;
}
