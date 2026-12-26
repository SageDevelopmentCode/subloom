import type { Tables } from '@/types/database.types';

export type School = Tables<'schools'>;
export type SchoolDocument = Tables<'school_documents'>;
export type DocumentKind = 'proof' | 'id_front' | 'id_back' | 'selfie';

/** Everything the server knows about the signed-in person. */
export type Account = {
  profile: Tables<'profiles'>;
  school: School | null;
  documents: SchoolDocument[];
};

export function hasDocument(account: Account, kind: DocumentKind): boolean {
  return account.documents.some((doc) => doc.kind === kind && doc.path !== null);
}

/** Answers can change until they are sent, and again when the team asks for more. */
export function canEdit(account: Account | null): boolean {
  return !account?.school || account.school.status === 'draft' || account.school.status === 'needs_more';
}
