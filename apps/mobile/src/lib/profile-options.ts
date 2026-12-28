// What a sub can add to their profile, and what to call each answer. Shared with apps/admin, so
// nothing here can depend on React Native.

export const PLACE_KINDS = [
  { value: 'classroom', label: 'Classroom', icon: 'book' },
  { value: 'tutoring', label: 'Tutoring', icon: 'pencil' },
  { value: 'childcare', label: 'Childcare', icon: 'blocks' },
  { value: 'camp', label: 'Camp', icon: 'sun' },
  { value: 'homeschool', label: 'Homeschool', icon: 'home' },
  { value: 'coaching', label: 'Coaching', icon: 'globe' },
] as const;

/** Places that often carry a family's own name. The database never shows those to a school. */
export const isFamilyKind = (kind: string | null) => kind === 'childcare' || kind === 'homeschool';

/** `label` sits under "How many years?". `words` stands on its own. */
export const YEARS = [
  { value: 'under_1', label: 'Under 1', words: 'Under 1 year' },
  { value: '1_3', label: '1 to 3', words: '1 to 3 years' },
  { value: '4_7', label: '4 to 7', words: '4 to 7 years' },
  { value: '8_plus', label: '8+', words: '8+ years' },
] as const;

export const GREAT_AT = [
  { value: 'reading', label: 'Reading', icon: 'book' },
  { value: 'math', label: 'Math', icon: 'math' },
  { value: 'science', label: 'Science', icon: 'flask' },
  { value: 'art', label: 'Art', icon: 'palette' },
  { value: 'music', label: 'Music', icon: 'music' },
  { value: 'outdoors', label: 'Outdoors', icon: 'leaf' },
  { value: 'feelings', label: 'Big feelings', icon: 'heart' },
  { value: 'languages', label: 'Languages', icon: 'globe' },
  { value: 'special_needs', label: 'Special needs', icon: 'smile' },
] as const;

/** `label` is on the choice. `short` is on a badge. `inWords` follows "your". */
export const CREDENTIAL_KINDS = [
  { value: 'certificate', label: 'Teaching certificate', short: 'Certificate', inWords: 'certificate', icon: 'award' },
  { value: 'degree', label: 'Degree', short: 'Degree', inWords: 'degree', icon: 'cap' },
  { value: 'cpr', label: 'CPR', short: 'CPR', inWords: 'CPR card', icon: 'heart' },
  { value: 'first_aid', label: 'First aid', short: 'First aid', inWords: 'first aid card', icon: 'cross' },
  { value: 'child_safety', label: 'Child safety', short: 'Child safety', inWords: 'child safety training', icon: 'shield' },
  { value: 'special_needs', label: 'Special needs', short: 'Special needs', inWords: 'special needs training', icon: 'smile' },
  { value: 'other', label: 'Other', short: 'Other', inWords: 'credential', icon: 'dots' },
] as const;

/** The five questions for whoever vouches. The web page and the team's site both use them. */
export const VOUCH_QUESTIONS = [
  { value: 'on_time', label: 'On time' },
  { value: 'prepared', label: 'Prepared' },
  { value: 'good_with_kids', label: 'Good with kids' },
  { value: 'calm', label: 'Calm when it is hard' },
  { value: 'trusted', label: 'Trust with your own child' },
] as const;

export type PlaceKind = (typeof PLACE_KINDS)[number]['value'];
export type Years = (typeof YEARS)[number]['value'];
export type GreatAt = (typeof GREAT_AT)[number]['value'];
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number]['value'];

export const HELLO_MAX = 140;
export const PLACES_MAX = 10;

/** One choice from a list, or undefined for a value this version of the app doesn't know. */
export function optionOf<T extends { value: string }>(options: readonly T[], value: string | null | undefined): T | undefined {
  return options.find((option) => option.value === value);
}

/** "8+ years" */
export function yearsWords(value: string): string {
  return optionOf(YEARS, value)?.words ?? '';
}

type AnyCredential = { kind: string; title: string | null; status: string; good_until: string | null };

/** What to call it. Something else goes by the name they gave it. */
export function credentialName({ kind, title }: Pick<AnyCredential, 'kind' | 'title'>): string {
  if (kind === 'other' && title) return title;
  return optionOf(CREDENTIAL_KINDS, kind)?.short ?? 'Credential';
}

/** The same, to go after "your": "your CPR card". */
export function credentialInWords({ kind, title }: Pick<AnyCredential, 'kind' | 'title'>): string {
  if (kind === 'other' && title) return title;
  return optionOf(CREDENTIAL_KINDS, kind)?.inWords ?? 'credential';
}

export type CredentialState = 'added' | 'waiting' | 'checked' | 'not_confirmed' | 'expired';

/** Where a credential stands. A card past its date no longer counts, whatever the team said about it. */
export function credentialState({ status, good_until }: AnyCredential, today: string): CredentialState {
  if (good_until && good_until < today) return 'expired';
  return status as CredentialState;
}
