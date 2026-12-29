import type { SubRating } from '@/lib/on-shift';
import type { ShelfBadge } from '@/components/profile/badge-shelf';
import type { Account } from '@/lib/account';
import { monthWords } from '@/lib/month';
import { headline } from '@/lib/profile';
import { CREDENTIAL_KINDS, credentialName, credentialState, optionOf } from '@/lib/profile-options';
import { EXPERIENCE, inLine, labelsOf, publicName } from '@/lib/sub-options';
import { DAYS, type Day, type Week } from '@/lib/week';

/**
 * Everything a school may see about a sub. The database makes it in `private.sub_view`, so anything that
 * isn't here never reaches the school's phone.
 */
export type SubView = Week & {
  id: string;
  /** First name and last initial, or the whole name once they are on the bench. */
  name: string;
  /** Only once they are on the bench. */
  phone: string | null;
  rate: number;
  /** From the middle of one ZIP code to the other. Null when we don't know. */
  miles: number | null;
  age_groups: string[];
  experience: string[];
  training: string[];
  great_at: string[];
  hello: string | null;
  places: ViewPlace[];
  credentials: ViewCredential[];
  saved: boolean;
  /** From schools they worked at. Null until there are three reviews. */
  rating?: SubRating | null;
  /** When this school may invite them again. Null means now. */
  ask_again_at: string | null;
  /** They are taking a break from every school. */
  paused?: boolean;
  /** Coming days they are usually free and now are not. Only once they are on the bench. */
  days_off?: string[] | null;
};
export type ViewPlace = {
  id: string;
  kind: string;
  title: string;
  years: string;
  age_groups: string[];
  created_at: string;
  vouched: boolean;
  /** Only once they said yes to this school, and never for a family. */
  place_name: string | null;
};
export type ViewCredential = { id: string; kind: string; title: string | null; status: string; good_until: string | null };

/** What a sub's own answers look like to a school. It follows the same rules as the database. */
export function viewOf({ profile, sub, places, credentials }: Account, today: string): SubView | null {
  if (!sub) return null;
  return {
    id: sub.id,
    name: publicName(profile.full_name),
    phone: null,
    rate: sub.hourly_rate ?? 0,
    miles: null,
    mornings: sub.free_mornings as Day[],
    afternoons: sub.free_afternoons as Day[],
    age_groups: sub.age_groups,
    experience: sub.experience,
    training: sub.training,
    great_at: sub.great_at,
    hello: sub.hello,
    places: places.map(({ id, kind, title, years, age_groups, created_at, vouch }) => ({
      id,
      kind,
      title,
      years,
      age_groups,
      created_at,
      vouched: !!vouch?.vouched_at,
      place_name: null,
    })),
    credentials: credentials
      .filter((one) => !['not_confirmed', 'expired'].includes(credentialState(one, today)))
      .map(({ id, kind, title, status, good_until }) => ({ id, kind, title, good_until, status: status === 'checked' ? 'checked' : 'added' })),
    saved: false,
    ask_again_at: null,
  };
}

/** Everything our team has checked. Both cards a school sees use this, so they always agree. */
export function checkedOf(credentials: readonly ViewCredential[], today: string): ShelfBadge[] {
  return [
    { key: 'id', icon: 'id', label: 'ID matched' },
    ...credentials
      .filter((one) => credentialState(one, today) === 'checked')
      .map((one): ShelfBadge => ({
        key: one.id,
        // Three dots say "other" in a list of choices, but not on something they earned.
        icon: one.kind === 'other' ? 'award' : (optionOf(CREDENTIAL_KINDS, one.kind)?.icon ?? 'award'),
        label: credentialName(one),
        note: one.good_until ? `to ${monthWords(one.good_until)}` : undefined,
      })),
  ];
}

/** The line under their name in search: their longest job, or the work with kids they signed up with. */
export function resultLine(places: readonly ViewPlace[], experience: readonly string[]): string {
  return headline(places) ?? inLine(labelsOf(EXPERIENCE, experience).map((label) => (label === 'Other' ? 'Other work with kids' : label)));
}

/** `checked` is something our team stands behind. */
export type ResultTag = { label: string; kind: 'checked' | 'vouched' | 'new' };

const TAGS_MAX = 3;

/** The few things worth saying in search, best first. */
export function resultTags(credentials: readonly ViewCredential[], places: readonly ViewPlace[], today: string): ResultTag[] {
  const vouched = places.filter((place) => place.vouched).length;
  // Names people type themselves can be long, so the ones every school knows go first.
  const known = [...credentials].sort((a, b) => Number(a.kind === 'other') - Number(b.kind === 'other'));
  const [id, ...earned] = checkedOf(known, today).map(({ label }): ResultTag => ({ label, kind: 'checked' }));
  return [
    ...earned.slice(0, vouched > 0 ? TAGS_MAX - 1 : TAGS_MAX),
    ...(vouched > 0 ? [{ label: `${vouched} vouched`, kind: 'vouched' } as const] : []),
    id,
    { label: 'New', kind: 'new' } as const,
  ].slice(0, TAGS_MAX);
}

/** How much of each weekday they are free. */
export function dayStates({ mornings, afternoons }: Week) {
  return DAYS.map(({ value, short }) => {
    const halves = Number(mornings.includes(value)) + Number(afternoons.includes(value));
    return { day: value, letter: short[0], free: (['none', 'half', 'all'] as const)[halves] };
  });
}
