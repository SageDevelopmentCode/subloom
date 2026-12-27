import type { Account, DocumentKind } from '@/lib/account';
import { supabase } from '@/lib/supabase';

type SavedFile = { kind: DocumentKind; path: string; file_name: string; content_type: string; size_bytes: number };

/** Where the papers and photos of one sign-up are kept. */
export type FileStore = {
  bucket: string;
  add: (file: SavedFile) => Promise<void>;
  /** Forgets a paper or photo. The row goes first, because a file in use can't be deleted. */
  remove: (kind: DocumentKind) => Promise<void>;
};

/** Null before the first answer is saved, when there is nothing to attach a file to. */
export function filesOf({ profile, school, sub }: Account): FileStore | null {
  if (profile.role === 'sub') return sub && subFiles(sub.id);
  return school && schoolFiles(school.id);
}

function schoolFiles(schoolId: string): FileStore {
  const bucket = 'school-documents';
  return {
    bucket,
    async add(file) {
      const { error } = await supabase.from('school_documents').insert({ school_id: schoolId, ...file });
      if (error) throw error;
    },
    async remove(kind) {
      const { data, error } = await supabase
        .from('school_documents')
        .delete()
        .eq('school_id', schoolId)
        .eq('kind', kind)
        .select('path');
      if (error) throw error;
      await removeFiles(bucket, data);
    },
  };
}

function subFiles(subId: string): FileStore {
  const bucket = 'sub-documents';
  return {
    bucket,
    async add(file) {
      const { error } = await supabase.from('sub_documents').insert({ sub_id: subId, ...file });
      if (error) throw error;
    },
    async remove(kind) {
      const { data, error } = await supabase
        .from('sub_documents')
        .delete()
        .eq('sub_id', subId)
        .eq('kind', kind)
        .select('path');
      if (error) throw error;
      await removeFiles(bucket, data);
    },
  };
}

async function removeFiles(bucket: string, rows: { path: string | null }[]) {
  const paths = rows.flatMap((row) => row.path ?? []);
  // If this fails the daily clean-up finds the file, since nothing points to it any more.
  if (paths.length > 0) await supabase.storage.from(bucket).remove(paths);
}
