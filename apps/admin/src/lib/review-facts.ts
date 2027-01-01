// What we know about the day of a review, next to what the review says. No imports, so the tests can load it
// alone.
export type Tag = 'on_time' | 'plan' | 'notes' | 'kids' | 'late' | 'no_plan' | 'left_early' | 'hard_time';
export type WrongFact = 'late' | 'left_early' | 'no_plan' | 'mixed_up' | 'other';
export type Why = 'right' | 'opinion' | 'unclear';

/** What the clock and the plan of that day say. */
export type DayFacts = {
  /** Times are said on the clock of the school. */
  zone: string;
  starts_at: string;
  ends_at: string;
  booked_at: string;
  has_plan: boolean;
  plan_changed_at: string | null;
  /** Saved since this feature. Empty for older days. */
  plan_opened_at: string | null;
  leaving: { said_at: string; leave_by: string | null; taken_at: string | null } | null;
  /** Later than the start for someone who said so, or who said yes late. */
  due_at: string;
  on_way: 'almost' | 'late_10' | 'late_20' | null;
  on_way_at: string | null;
  in_at: string | null;
  in_by: 'sub' | 'school' | null;
  out_at: string | null;
  fixed: boolean;
  state: string;
  said_in: string | null;
  said_out: string | null;
  final_in: string | null;
  final_out: string | null;
  agreed_by: 'school' | 'sub' | 'time' | 'team' | null;
};

export const TAGS: Record<Tag, string> = {
  on_time: 'On time', plan: 'Followed the plan', notes: 'Good notes', kids: 'Great with kids', late: 'Came late', no_plan: 'Skipped the plan', left_early: 'Left early', hard_time: 'Hard time with kids',
};
/** What the sub says, as the app asks it. */
export const SAYS: Record<WrongFact, string> = {
  late: 'They were on time', left_early: 'They did not leave early', no_plan: 'They followed the plan', mixed_up: 'It is about someone else', other: 'Something else',
};
/** What our team ticks before it can take one off. */
export const FOUND: Record<WrongFact, string> = {
  late: '"Came late" is wrong', left_early: '"Left early" is wrong', no_plan: '"Skipped the plan" is wrong', mixed_up: 'It is about someone else, or another day', other: 'Something else in it is wrong',
};
export const WHYS: readonly { value: Why; label: string; then: string }[] = [
  { value: 'right', label: 'The facts match', then: 'They read: "The facts match what it says."' },
  { value: 'opinion', label: 'It is an opinion', then: 'They read: "It says how the school saw the day. That is not a fact we can check."' },
  { value: 'unclear', label: 'We can not find out', then: 'They read: "We could not find out for sure, so we left it as it is."' },
];

/** What can be wrong in this review: only what it says. */
export const canBeWrong = (tags: readonly Tag[]): WrongFact[] => [...(['late', 'left_early', 'no_plan'] as const).filter((tag) => tags.includes(tag)), 'mixed_up', 'other'];

/** `wrong`: what we know does not match it. `right`: it does. `open`: it can't tell, so call. */
export type Row = { says: string; know: string[]; shows: 'wrong' | 'right' | 'open'; proof: string };

const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? '' : 's'}`;
const MINUTE = 60_000;
const minutes = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / MINUTE);

/** One row for everything the review says went wrong. */
export function factRows(tags: readonly Tag[], stars: number, facts: DayFacts): Row[] {
  const at = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: facts.zone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const moment = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: facts.zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  // Typed in by someone, and not tapped at the door.
  const typed = facts.fixed || facts.in_by === 'school';
  const rows: Row[] = [];

  if (tags.includes('late')) {
    const came = facts.in_at ?? facts.final_in;
    const late = came ? minutes(facts.due_at, came) : null;
    rows.push({
      says: TAGS.late,
      know: [
        `Due at ${at(facts.due_at)}${minutes(facts.starts_at, facts.due_at) > 0 ? `, later than the start at ${at(facts.starts_at)}` : ''}`,
        facts.in_at ? `Clocked in at ${at(facts.in_at)}, by the ${facts.in_by === 'school' ? 'school' : 'sub'}` : 'No clock in',
        ...(facts.on_way && facts.on_way !== 'almost' && facts.on_way_at ? [`Said at ${at(facts.on_way_at)} they would be ${facts.on_way === 'late_10' ? 10 : 20} minutes late`] : []),
        ...(facts.final_in ? [`Hours agreed from ${at(facts.final_in)}`] : []),
        ...(facts.fixed ? ['A time was changed by hand'] : []),
      ],
      shows: late === null ? 'open' : late > 0 ? 'right' : typed ? 'open' : 'wrong',
      proof: late === null ? 'No, there is no time' : late > 0 ? `Yes, ${count(late, 'minute')} late` : typed ? 'Only partly. The time was typed in, so call both' : 'Yes, on time',
    });
  }
  if (tags.includes('left_early')) {
    const went = facts.final_out ?? facts.out_at;
    const early = went ? minutes(went, facts.ends_at) : null;
    const taken = facts.leaving?.taken_at;
    rows.push({
      says: TAGS.left_early,
      know: [
        `Booked until ${at(facts.ends_at)}`,
        facts.out_at ? `Clocked out at ${at(facts.out_at)}` : 'No clock out',
        ...(facts.final_out ? [`Hours agreed until ${at(facts.final_out)}`] : []),
        ...(facts.leaving ? [`Told the school at ${at(facts.leaving.said_at)} that they had to leave`] : []),
        ...(taken ? [`Someone took over at ${at(taken)}`] : []),
      ],
      shows: early === null ? 'open' : early > 0 ? 'right' : facts.fixed ? 'open' : 'wrong',
      proof: early === null ? 'No, there is no time' : early > 0 ? `Yes, ${count(early, 'minute')} early` : facts.fixed ? 'Only partly. A time was changed by hand, so call both' : 'Yes, until the end',
    });
  }
  if (tags.includes('no_plan')) {
    rows.push({
      says: TAGS.no_plan,
      know: [
        facts.has_plan ? 'The teacher has a day plan' : 'The teacher has no day plan',
        ...(facts.has_plan ? [facts.plan_opened_at ? `Opened ${moment(facts.plan_opened_at)}` : 'We do not know if it was opened'] : []),
        ...(facts.plan_changed_at && Date.parse(facts.plan_changed_at) > Date.parse(facts.starts_at) ? [`The plan changed ${moment(facts.plan_changed_at)}, after the day began`] : []),
      ],
      shows: 'open',
      proof: 'Only partly. Opened is not the same as followed, so call both',
    });
  }
  const opinions = [...(tags.includes('hard_time') ? [TAGS.hard_time] : []), count(stars, 'star')];
  rows.push({ says: opinions.join(', '), know: [], shows: 'open', proof: 'No, it is an opinion. It stays' });
  return rows;
}

type Rating = { count: number; stars: number | null; count_without: number; stars_without: number | null };
/** What taking it off does to their stars. They show from three reviews on. */
export function starsAfter({ count: all, stars, count_without: left, stars_without: after }: Rating): string {
  if (left < 3) return all < 3 ? 'They have no stars yet, and that stays so.' : `Only ${count(left, 'review')} would be left, so no stars show until there are 3.`;
  return `Their stars go from ${Number(stars).toFixed(1)} to ${Number(after).toFixed(1)}, everywhere at once.`;
}
