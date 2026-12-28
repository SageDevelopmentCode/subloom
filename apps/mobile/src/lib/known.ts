import type { KnownInvite } from '@/lib/bench-api';

/** How a school knows someone. The database has the same list in `known_invites`. */
export const KNOWS = [
  { value: 'worked_here', label: 'Worked here before', icon: 'school' },
  { value: 'parent', label: 'A parent at our school', icon: 'heart' },
  { value: 'other', label: 'Another way', icon: 'dots' },
] as const;
export type Knows = (typeof KNOWS)[number]['value'];

const DAY = 24 * 60 * 60 * 1000;
/** The database has the same number in `prepare_known_invite`. */
const REMIND_AFTER = 3 * DAY;

/** What can be done about an invite nobody answered yet, and one line that says where it stands. */
export function knownState({ emailed_at, reminded_at, expires_at }: KnownInvite, now: number): { line: string; again: 'send' | 'remind' | null } {
  if (!emailed_at) return { line: 'The email did not go out', again: 'send' };
  const left = Math.max(1, Math.ceil((Date.parse(expires_at) - now) / DAY));
  const open = `${left} ${left === 1 ? 'day' : 'days'} left`;
  if (reminded_at) return { line: `Reminded. ${open}`, again: null };
  return { line: `${open} to answer`, again: now - Date.parse(emailed_at) >= REMIND_AFTER ? 'remind' : null };
}
