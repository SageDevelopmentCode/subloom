import type { TeamPause } from '@/lib/safety';
import type { Tables } from '@/types/database.types';

export type School = Tables<'schools'>;
export type SchoolDocument = Tables<'school_documents'>;
export type Sub = Tables<'subs'>;
export type SubDocument = Tables<'sub_documents'>;
export type Reference = Tables<'sub_references'>;
export type Vouch = Tables<'sub_vouches'>;
export type Place = Tables<'sub_places'> & { vouch: Vouch | null };
export type Credential = Tables<'sub_credentials'>;
export type DocumentKind = 'proof' | 'id_front' | 'id_back' | 'selfie';

/** Everything the server knows about the signed-in person. */
export type Account = {
  profile: Tables<'profiles'>;
  school: School | null;
  sub: Sub | null;
  /** The two people a sub names, in order. */
  references: Reference[];
  /** Past jobs with kids, oldest first. Only an approved sub has any. */
  places: Place[];
  /** Certificates, cards and training they added, oldest first. Only an approved sub has any. */
  credentials: Credential[];
  /** Coming days that differ from their usual week. Only an approved sub has any. */
  days: Tables<'sub_days'>[];
  /** The papers and photos of the side they are on. */
  documents: (SchoolDocument | SubDocument)[];
  /** Our team paused them, or did until not long ago. Not a break, and not a school pausing one sub. */
  pause: TeamPause | null;
};

/** The two kinds of sign-up. */
export type Side = 'school' | 'sub';

/** The sign-up of the side they are on. */
export function signUpOf(account: Account | null): School | Sub | null {
  return (account?.profile.role === 'sub' ? account.sub : account?.school) ?? null;
}

export function hasDocument(account: Account, kind: DocumentKind): boolean {
  return account.documents.some((doc) => doc.kind === kind && doc.path !== null);
}

/** Answers can change until they are sent, and again when the team asks for more. */
export function canEdit(account: Account | null): boolean {
  const signUp = signUpOf(account);
  return !signUp || signUp.status === 'draft' || signUp.status === 'needs_more';
}

/** They have days and pay here. Someone who was taken off keeps what is not settled yet. */
export const maySettle = (account: Account | null) => ['approved', 'declined'].includes(signUpOf(account)?.status ?? '');
