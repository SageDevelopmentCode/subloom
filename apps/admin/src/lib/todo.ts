import 'server-only';

import { requireAdmin } from '@/lib/require-admin';
import type { Side } from '@/lib/review';

export type Waiting = {
  id: string;
  side: Side;
  href: string;
  name: string;
  about: string;
  since: string;
  byVideo: boolean;
  /** They were answered before and sent it back. */
  again: boolean;
};

/** Everyone waiting for an answer, schools and subs together, longest wait first. */
export async function listWaiting(): Promise<Waiting[]> {
  const { supabase } = await requireAdmin();
  const [schools, subs] = await Promise.all([
    supabase
      .from('schools')
      .select('id, name, city, state, submitted_at, proof_by_video, id_by_video, owner:profiles(full_name), reviews:school_reviews(id)')
      .eq('status', 'in_review'),
    supabase
      .from('subs')
      .select('id, zip, submitted_at, id_by_video, person:profiles(full_name), reviews:sub_reviews(id)')
      .eq('status', 'in_review'),
  ]);
  if (schools.error) throw schools.error;
  if (subs.error) throw subs.error;

  return [
    ...schools.data.map((school) => ({
      id: school.id,
      side: 'school' as const,
      href: `/schools/${school.id}`,
      name: school.name ?? 'No name yet',
      about: [school.owner?.full_name, [school.city, school.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
      since: school.submitted_at!,
      byVideo: school.proof_by_video || school.id_by_video,
      again: school.reviews.length > 0,
    })),
    ...subs.data.map((sub) => ({
      id: sub.id,
      side: 'sub' as const,
      href: `/subs/${sub.id}`,
      name: sub.person?.full_name ?? 'No name yet',
      about: ['Sub', sub.zip].filter(Boolean).join(' · '),
      since: sub.submitted_at!,
      byVideo: sub.id_by_video,
      again: sub.reviews.length > 0,
    })),
  ].sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
}

/** Where to go after answering this one. */
export async function nextWaiting(after: string): Promise<string | null> {
  const waiting = await listWaiting();
  return waiting.find((one) => one.id !== after)?.href ?? null;
}
