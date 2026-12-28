import { searchArgs, type Filters } from '@/lib/find';
import type { SubView } from '@/lib/school-view';
import { supabase } from '@/lib/supabase';

/** How many come at a time. */
export const PAGE = 20;

export type Found = { total: number; subs: SubView[] };

/** Subs near the school: the best fit for the days asked for, then the nearest. */
export async function searchSubs(filters: Filters, skip = 0): Promise<Found> {
  const { data, error } = await supabase.rpc('search_subs', { ...searchArgs(filters), skip, take: PAGE });
  if (error) throw error;
  return data as unknown as Found;
}

/** Only how many there are. */
export async function countSubs(filters: Filters): Promise<number> {
  const { data, error } = await supabase.rpc('search_subs', { ...searchArgs(filters), take: 0 });
  if (error) throw error;
  return (data as unknown as Found).total;
}

/** One sub, as they are right now. Null when they are not on Subloom anymore. */
export async function fetchSub(sub: string): Promise<SubView | null> {
  const { data, error } = await supabase.rpc('see_sub', { sub });
  if (error) throw error;
  return data as unknown as SubView | null;
}

/** Everyone the school put a heart on, the newest first. */
export async function fetchSaved(): Promise<SubView[]> {
  const { data, error } = await supabase.rpc('my_saved_subs');
  if (error) throw error;
  return data as unknown as SubView[];
}

export async function saveSub(sub: string, saved: boolean) {
  const { error } = await supabase.rpc('save_sub', { sub, saved });
  if (error) throw error;
}
