import 'server-only';

import { STATUSES, type Status } from '@/lib/format';
import { isId, like, PAGE_SIZE } from '@/lib/list';
import type { DayRecord } from '@/lib/days';
import { requireAdmin } from '@/lib/require-admin';

export async function countSubs(): Promise<Record<Status, number>> {
  const { supabase } = await requireAdmin();
  const counts = await Promise.all(
    STATUSES.map(async ({ value }) => {
      const { count, error } = await supabase.from('subs').select('id', { count: 'exact', head: true }).eq('status', value);
      if (error) throw error;
      return [value, count ?? 0] as const;
    })
  );
  return Object.fromEntries(counts) as Record<Status, number>;
}

/** One page of subs, newest change first. A search looks through every status, by name or by ZIP code. */
export async function listSubs({ status, search, page }: { status: Status; search: string; page: number }) {
  const { supabase } = await requireAdmin();
  const words = like(search);
  if (words === null) return { subs: [], total: 0 };

  let query = supabase
    .from('subs')
    .select('id, zip, state, status, hourly_rate, updated_at, person:profiles!inner(full_name)', { count: 'exact' });
  if (!words) query = query.eq('status', status);
  else if (/^\d+$/.test(words)) query = query.ilike('zip', `${words}%`);
  else query = query.ilike('person.full_name', `%${words}%`);

  const { data, count, error } = await query
    .order('updated_at', { ascending: false })
    .order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // Asking for a page past the end is an empty page, not a failure.
  if (error?.code === 'PGRST103') return { subs: [], total: 0 };
  if (error) throw error;
  return { subs: data, total: count ?? 0 };
}

/** One sub with their references, photos and earlier answers. Null when there is no such sub. */
export async function getSub(id: string) {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return null;
  const { data, error } = await supabase
    .from('subs')
    .select(
      '*, person:profiles(full_name, phone, created_at), references:sub_references(*, answer:sub_reference_notes(*)), documents:sub_documents(*), reviews:sub_reviews(*), places:sub_places(*), credentials:sub_credentials(*), vouches:sub_vouch_answers(*)'
    )
    .eq('id', id)
    .order('position', { referencedTable: 'sub_references' })
    .order('created_at', { referencedTable: 'sub_reviews', ascending: false })
    .order('created_at', { referencedTable: 'sub_places' })
    .order('created_at', { referencedTable: 'sub_credentials' })
    .order('created_at', { referencedTable: 'sub_vouch_answers', ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const [email, inviters, requests, days] = await Promise.all([
    supabase.rpc('sub_email', { sub: id }),
    supabase.rpc('sub_inviters', { sub: id }),
    supabase.rpc('open_requests', { sub: id }),
    supabase.rpc('sub_record', { sub: id }),
  ]);
  if (email.error) throw email.error;
  if (inviters.error) throw inviters.error;
  if (requests.error) throw requests.error;
  if (days.error) throw days.error;
  return { ...data, email: email.data as string | null, inviters: inviters.data as Inviter[], requests: requests.data, days: days.data as DayRecord };
}

/** A school that asked this person to sign up, because it knows them already. */
export type Inviter = { id: string; name: string | null; knows: string };

export type SubDetail = NonNullable<Awaited<ReturnType<typeof getSub>>>;
