// What the list of activity says. No imports that run, so the tests can load it alone.
import type { IconName } from '@mobile/components/ui/icon-paths';

export type Side = 'school' | 'sub';
export type Show = 'all' | 'got' | 'did' | 'failed';

/** Something that one school or sub got or did. The database never puts anything private in `words`. */
export type ActivityLine = {
  id: number;
  at: string;
  what: 'got' | 'did';
  kind: string;
  /** Null when it is about nobody we may name, or someone without an account. */
  side: Side | null;
  name: string | null;
  page_id: string | null;
  /** '{other}' stands for the other one. */
  words: string;
  how: 'push' | 'email' | null;
  state: 'waiting' | 'sent' | 'failed' | null;
  other: { name: string; side: Side | null; page_id: string | null } | null;
};

export type ActivityQuery = { show: Show; side: Side | null; search: string; about: string | null; page: number };
type Params = Record<string, string | string[] | undefined>;

export const SHOWS: { value: Show; label: string; empty: string }[] = [
  { value: 'all', label: 'All', empty: 'Nothing happened yet.' },
  { value: 'got', label: 'They got', empty: 'No alerts or emails yet.' },
  { value: 'did', label: 'They did', empty: 'Nobody did anything yet.' },
  { value: 'failed', label: 'Did not go out', empty: 'Every alert went out.' },
];
export const SIDES: { value: Side | null; label: string }[] = [
  { value: null, label: 'Everyone' },
  { value: 'school', label: 'Schools' },
  { value: 'sub', label: 'Subs' },
];

/** What the address asks for, with anything odd put right. */
export function readActivityQuery(params: Params): ActivityQuery {
  const one = (name: string) => [params[name]].flat()[0] ?? '';
  const about = one('about');
  return {
    show: SHOWS.find(({ value }) => value === one('show'))?.value ?? 'all',
    side: SIDES.find(({ value }) => value === one('side'))?.value ?? null,
    search: one('q').trim().slice(0, 80),
    about: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(about) ? about : null,
    page: Math.min(100_000, Math.max(1, Math.floor(Number(one('page'))) || 1)),
  };
}

/** The address of the same list with something changed. That always starts on the first page. */
export function activityLink(query: ActivityQuery, change: Partial<ActivityQuery>): string {
  const { show, side, search, about, page } = { ...query, page: 1, ...change };
  const params = new URLSearchParams();
  if (show !== 'all') params.set('show', show);
  if (side) params.set('side', side);
  if (search) params.set('q', search);
  if (about) params.set('about', about);
  if (page > 1) params.set('page', String(page));
  return params.size > 0 ? `/activity?${params}` : '/activity';
}

/** How it reached them. Null for what they did. */
export function howItWent({ state, how }: Pick<ActivityLine, 'state' | 'how'>): { label: string; tone: 'done' | 'wait' | 'fix' } | null {
  if (state === 'waiting') return { label: 'Waiting', tone: 'wait' };
  if (state === 'failed') return { label: 'Did not go out', tone: 'fix' };
  if (state === 'sent') return { label: how === 'push' ? 'Push' : how === 'email' ? 'Email' : 'Sent', tone: 'done' };
  return null;
}

const ICONS: Record<string, IconName> = {
  joining: 'leaf',
  credential: 'award',
  vouch: 'thumb',
  decision: 'paper',
  invite: 'mail',
  yes: 'check',
  bench: 'heart',
  no: 'close',
  pause: 'pause',
  chat: 'chat',
  ask: 'calendar',
  day: 'calendar',
  clock: 'clock',
  hours: 'clock',
  review: 'smile',
  pay: 'cash',
  problem: 'flag',
  gone: 'person',
};

/** What they got is a bell or a letter. What they did has a picture of its own. */
export function iconOf({ what, how, kind }: Pick<ActivityLine, 'what' | 'how' | 'kind'>): IconName {
  if (what === 'got') return how === 'email' ? 'mail' : 'bell';
  return ICONS[kind] ?? 'dots';
}

const central = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', ...options });
const dayKey = central({ dateStyle: 'short' });
const longDay = central({ weekday: 'long', month: 'long', day: 'numeric' });
const clock = central({ timeStyle: 'short' });

/** "7:42 AM", in Central time like the rest of the site. */
export const clockWords = (at: string) => clock.format(new Date(at));

/** The lines by day, in the order they came. */
export function byDay(lines: ActivityLine[], now = Date.now()): { title: string; lines: ActivityLine[] }[] {
  const today = dayKey.format(now);
  // Noon of the day before. A day can be 23 or 25 hours long.
  const [month, day, year] = today.split('/').map(Number);
  const yesterday = dayKey.format(Date.UTC(2000 + year, month - 1, day - 1, 18));
  const days: { title: string; lines: ActivityLine[] }[] = [];
  for (const line of lines) {
    const key = dayKey.format(new Date(line.at));
    const title = key === today ? 'Today' : key === yesterday ? 'Yesterday' : longDay.format(new Date(line.at));
    if (days.at(-1)?.title === title) days.at(-1)!.lines.push(line);
    else days.push({ title, lines: [line] });
  }
  return days;
}
