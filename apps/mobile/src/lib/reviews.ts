// The reviews about a sub, and what happens when one of them is wrong. Our team takes one off only when a fact in it
// is wrong, so what someone can pick here is what can be checked.
import type { IconName } from '@/components/ui/icon-paths';
import { tagWords, type SubRating, type SubTag } from '@/lib/on-shift';
import { byPhone, type SafetyStep } from '@/lib/safety';
import { timeLeft } from '@/lib/shifts';

const DAY = 24 * 60 * 60 * 1000;

// As the database sends it -----------------------------------------------------------------------------

export type WrongFact = 'late' | 'left_early' | 'no_plan' | 'mixed_up' | 'other';

export type ReviewAsk = {
  at: string;
  /** What we promised. */
  decide_by: string;
  ended_at?: string | null;
  /** `gone`: the school left Subloom first, and the review went with it. */
  answer?: 'removed' | 'stays' | 'gone' | null;
  why?: 'right' | 'opinion' | 'unclear' | null;
};

/** For a sub: a review about them. For a school: one it wrote that our team took off. */
export type MyReview = {
  /** The id of the day. */
  id: string;
  who: string;
  day: string;
  shown_at: string;
  /** Left out once it is off. */
  stars?: number;
  tags?: SubTag[];
  /** They did not open it yet. */
  new: boolean;
  /** Until when they can ask us to look. Left out when there is nothing to ask. */
  ask_by?: string;
  ask?: ReviewAsk;
  /** Only for the school: which facts were wrong. */
  found?: WrongFact[] | null;
};

// What they can ask ------------------------------------------------------------------------------------

export const WORDS_MAX = 500;

const FACTS: readonly { value: WrongFact; tag: SubTag; label: string; icon: IconName }[] = [
  { value: 'late', tag: 'late', label: 'I was on time', icon: 'clock' },
  { value: 'left_early', tag: 'left_early', label: 'I did not leave early', icon: 'flag' },
  { value: 'no_plan', tag: 'no_plan', label: 'I followed the plan', icon: 'listing' },
];

/** Only what this review says, and what can be wrong in any of them. */
export const wrongOptions = (tags: readonly SubTag[] = []): readonly { value: WrongFact; label: string; icon: IconName }[] => [
  ...FACTS.filter(({ tag }) => tags.includes(tag)).map(({ value, label, icon }) => ({ value, label, icon })),
  { value: 'mixed_up', label: 'It is about someone else', icon: 'person' },
  { value: 'other', label: 'Something else', icon: 'dots' },
];

// Where one stands ---------------------------------------------------------------------------------------

/** `quiet`: there is nothing to ask, or the time to ask is over. */
export type Standing = 'open' | 'asked' | 'removed' | 'stays' | 'gone' | 'quiet';

export function standingOf({ ask, ask_by, found, stars }: MyReview, now: number): Standing {
  if (found !== undefined) return 'removed';
  if (ask?.answer) return ask.answer;
  if (ask) return 'asked';
  // Taken off without being asked. Nothing does that now.
  if (!stars) return 'removed';
  return ask_by && Date.parse(ask_by) > now ? 'open' : 'quiet';
}

/** "12 days left". Under a day it counts hours. */
export function daysLeft(until: string, now: number): string {
  const left = Date.parse(until) - now;
  return left < 1.5 * DAY ? timeLeft(until, now) : `${Math.round(left / DAY)} days left`;
}

export const reviewIsLate = ({ ask }: MyReview, now: number) => !!ask && !ask.answer && Date.parse(ask.decide_by) <= now;

/** One line for the list. */
export function reviewLine(review: MyReview, now: number): string {
  const standing = standingOf(review, now);
  if (standing === 'asked') return reviewIsLate(review, now) ? 'Our team is still looking' : `Our team looks, by ${byPhone(review.ask!.decide_by, now)}`;
  if (standing === 'removed') return 'We took it off';
  if (standing === 'gone') return 'They left, so it is gone';
  const tags = tagWords(review.tags ?? []).join(' · ');
  return standing === 'stays' ? 'We checked, and it stays' : tags || 'No comments';
}

/** What happened, what happens next, and by when. */
export const askSteps = ({ at, decide_by }: ReviewAsk, now: number): SafetyStep[] => [
  { title: 'You asked us to look', line: byPhone(at, now), state: 'done' },
  { title: 'A person checks the facts', line: Date.parse(decide_by) > now ? `By ${byPhone(decide_by, now)}` : 'It is taking longer', state: 'now' },
  { title: 'You hear what we decide', line: 'Until then it still counts', state: 'later' },
];

// How it ended ---------------------------------------------------------------------------------------------

/** For the sub. Never that someone lied: most of these are mix-ups. */
export function endWords({ ask, who }: MyReview, rating: SubRating | null): { title: string; line: string; next: string | null } {
  if (ask?.answer === 'gone') {
    return { title: 'This review is gone', line: `${who} left Subloom, so it does not count any more.`, next: null };
  }
  if (ask?.answer === 'stays') {
    const why = {
      right: 'The facts match what it says.',
      opinion: 'It says how the school saw the day. That is not a fact we can check.',
      unclear: 'We could not find out for sure, so we left it as it is.',
    }[ask.why ?? 'unclear'];
    return { title: 'This review stays', line: why, next: 'Your next shifts count too.' };
  }
  return { title: 'We took it off', line: 'You were right to ask.', next: rating ? `Your stars are now ${rating.stars.toFixed(1)}.` : 'Your stars show again after 3 reviews.' };
}

/** For the school that wrote it. It must never feel punished for an honest one. */
export function takenWords({ found }: MyReview): string {
  const facts = found ?? [];
  if (facts.includes('late') || facts.includes('left_early')) return 'The clock times showed something else, so we took it off.';
  if (facts.includes('mixed_up')) return 'It was about someone else, or another day, so we took it off.';
  return 'What we know about that day showed something else, so we took it off.';
}

// News ---------------------------------------------------------------------------------------------------

/** One for each answer, so it is news once. */
export const answerKey = ({ id, ask }: MyReview) => `review:${id}:${ask?.answer ?? 'removed'}`;
/** Our team answered, and this phone has not shown it. */
export const isNews = (review: MyReview, seen: readonly string[], now: number) => ['removed', 'stays', 'gone'].includes(standingOf(review, now)) && !seen.includes(answerKey(review));
