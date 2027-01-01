import 'server-only';

import { isId } from '@/lib/list';
import { requireAdmin } from '@/lib/require-admin';
import type { DayFacts, Tag, Why, WrongFact } from '@/lib/review-facts';

export type WaitingReview = { id: string; since: string; decide_by: string; name: string | null; about: string };

/** A review someone says is wrong, with what we know about that day. Never if they want each other again. */
export type ReviewAsk = {
  id: string;
  day: string;
  with_name: string;
  wrong: WrongFact[];
  words: string | null;
  asked_at: string;
  decide_by: string;
  ended_at: string | null;
  answer: 'removed' | 'stays' | 'gone' | null;
  found: WrongFact[] | null;
  why: Why | null;
  /** These three are gone when the school deleted its account. */
  review: { stars: number; tags: Tag[]; at: string } | null;
  facts: DayFacts | null;
  school: { id: string; name: string | null; person: string | null; phone: string | null } | null;
  sub: { id: string; name: string | null; phone: string | null };
  /** How often this sub asked us, and how often we took one off. */
  asked: number;
  removed: number;
  rating: { count: number; stars: number | null; count_without: number; stars_without: number | null };
};

export async function getReviewAsk(id: string): Promise<ReviewAsk | null> {
  if (!isId(id)) return null;
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('open_review_ask', { ask: id });
  if (error) throw error;
  return data as ReviewAsk | null;
}
