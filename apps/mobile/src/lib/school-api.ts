import type { Account, DocumentKind, School } from '@/lib/account';
import { supabase } from '@/lib/supabase';
import type { TablesInsert, TablesUpdate } from '@/types/database.types';

export const BUCKET = 'school-documents';

/** Null when the person no longer has an account. */
export async function fetchAccount(userId: string): Promise<Account | null> {
  const [profile, school] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('schools')
      .select('*, documents:school_documents(*)')
      .eq('owner_id', userId)
      .maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (school.error) throw school.error;
  if (!profile.data) return null;

  if (!school.data) return { profile: profile.data, school: null, documents: [] };
  const { documents, ...rest } = school.data;
  return { profile: profile.data, school: rest, documents };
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

/** Forgets a paper or photo. The row goes first, because a file in use can't be deleted. */
export async function removeDocument(school: School, kind: DocumentKind) {
  const { data, error } = await supabase
    .from('school_documents')
    .delete()
    .eq('school_id', school.id)
    .eq('kind', kind)
    .select('path');
  if (error) throw error;
  const paths = data.flatMap((row) => row.path ?? []);
  // If this fails the daily clean-up finds the file, since nothing points to it any more.
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
}
