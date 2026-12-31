import 'server-only';

import { STATUSES, type Status } from '@/lib/format';
import { isId, like, PAGE_SIZE } from '@/lib/list';
import type { SchoolRecord } from '@/lib/days';
import { requireAdmin } from '@/lib/require-admin';

export async function countSchools(): Promise<Record<Status, number>> {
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

  const words = like(search);
  if (words === null) return { schools: [], total: 0 };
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

  const [email, bench, days] = await Promise.all([supabase.rpc('school_owner_email', { school: id }), supabase.rpc('school_bench', { school: id }), supabase.rpc('school_record', { school: id })]);
  if (email.error) throw email.error;
  if (bench.error) throw bench.error;
  if (days.error) throw days.error;
  return { ...data, email: email.data as string | null, bench: bench.data as BenchCounts, days: days.data as SchoolRecord };
}

/** How a school is doing with its bench, only in numbers. */
export type BenchCounts = {
  subs: number;
  /** How many of those have a background check that ran out. */
  ran_out: number;
  on_their_way: number;
  /** In the app and by email, that nobody has answered yet. */
  invites: number;
  /** The days it lets subs find it for. Null when it doesn't. */
  listed_days: string[] | null;
  /** Subs that asked to join and wait for an answer. */
  requests: number;
};

export type SchoolDetail = NonNullable<Awaited<ReturnType<typeof getSchool>>>;
