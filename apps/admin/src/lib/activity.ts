import 'server-only';

import type { ActivityLine, ActivityQuery } from '@/lib/activity-text';
import { requireAdmin } from '@/lib/require-admin';

/** One page of what schools and subs got and did, newest first. `about` is the name of the one it is about. */
export async function listActivity({ show, side, search, about, page }: ActivityQuery) {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('list_activity', {
    show,
    page,
    ...(side && { side }),
    ...(search && { search }),
    ...(about && { about }),
  });
  if (error) throw error;
  return data as { total: number; lines: ActivityLine[]; about: string | null };
}
