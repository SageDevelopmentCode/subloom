import 'server-only';

import { STATUSES, type Status } from '@/lib/format';
import { requireAdmin } from '@/lib/require-admin';

export const PAGE_SIZE = 50;

/** Schools waiting for an answer, longest wait first. */
export async function listWaiting() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from('schools')
    .select('id, name, city, state, submitted_at, proof_by_video, id_by_video, owner:profiles(full_name), reviews:school_reviews(id)')
    .eq('status', 'in_review')
    .order('submitted_at');
  if (error) throw error;
  return data;
}

export type Waiting = Awaited<ReturnType<typeof listWaiting>>[number];

export async function countByStatus(): Promise<Record<Status, number>> {
  const { supabase } = await requireAdmin();
  const counts = await Promise.all(
    STATUSES.map(async ({ value }) => {
      const { count, error } = await supabase.from('schools').select('id', { count: 'exact', head: true }).eq('status', value);
      if (error) throw error;
      return [value, count ?? 0] as const;
    })
  );
  return Object.fromEntries(counts) as Record<Status, number>;
}

/** One page of schools, newest change first. A search looks through every status. */
export async function listSchools({ status, search, page }: { status: Status; search: string; page: number }) {
  const { supabase } = await requireAdmin();
  let query = supabase
    .from('schools')
    .select('id, name, city, state, zip, status, updated_at, submitted_at, owner:profiles(full_name)', { count: 'exact' });

  // These characters mean something in a filter, so each one matches anything instead.
  const words = search.replace(/[,()"\\%*:_]+/g, '%').trim();
  if (words && !/[^%\s]/.test(words)) return { schools: [], total: 0 };
  query = words
    ? query.or(['name', 'city', 'zip'].map((column) => `${column}.ilike."%${words}%"`).join(','))
    : query.eq('status', status);

  const { data, count, error } = await query
    .order('updated_at', { ascending: false })
    .order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // Asking for a page past the end is an empty page, not a failure.
  if (error?.code === 'PGRST103') return { schools: [], total: 0 };
  if (error) throw error;
  return { schools: data, total: count ?? 0 };
}

/** One school with its owner, papers and earlier answers. Null when there is no such school. */
export async function getSchool(id: string) {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return null;
  const { data, error } = await supabase
    .from('schools')
    .select('*, owner:profiles(full_name, phone, created_at), documents:school_documents(*), reviews:school_reviews(*)')
    .eq('id', id)
    .order('created_at', { referencedTable: 'school_reviews', ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const email = await supabase.rpc('school_owner_email', { school: id });
  if (email.error) throw email.error;
  return { ...data, email: email.data as string | null };
}

export type SchoolDetail = NonNullable<Awaited<ReturnType<typeof getSchool>>>;

/** The next school to look at after this one. */
export async function nextWaiting(after: string): Promise<string | null> {
  const waiting = await listWaiting();
  return waiting.find((school) => school.id !== after)?.id ?? null;
}

export function isId(value: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
