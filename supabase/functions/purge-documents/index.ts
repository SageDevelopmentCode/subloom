// Deletes the ID photos, papers and credential photos whose time is up. Runs once a day from pg_cron.
// The rules for what is due live in the documents_to_purge() database function.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.121.0';

/** Each bucket of files, and the table that says whose they are. */
const TABLES = {
  'school-documents': 'school_documents',
  'sub-documents': 'sub_documents',
  'sub-credentials': 'sub_credentials',
  'lost-email': 'lost_email_photos',
} as const;
type Bucket = keyof typeof TABLES;

type Due = { document_id: string | null; bucket: Bucket; path: string; forget: boolean };

Deno.serve(async (request) => {
  const secret = Deno.env.get('PURGE_SECRET');
  if (!secret || request.headers.get('x-purge-secret') !== secret) {
    return Response.json({ error: 'Not allowed' }, { status: 401 });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  /** Tells the team in Discord too, because files that stay break a promise to the people in them. */
  async function fail(what: string, why: string) {
    console.error(what, why);
    const { error } = await admin.rpc('report_error', {
      source: 'functions',
      place: 'deleting ID photos and papers on time',
      message: `${what}: ${why}`,
    });
    if (error) console.error('Could not report that error', error.message);
    return Response.json({ error: what }, { status: 500 });
  }

  const { data, error } = await admin.rpc('documents_to_purge');
  if (error) return fail('Could not list files', error.message);
  const due = data as Due[];
  if (due.length === 0) return Response.json({ deleted: 0 });

  // Each kind on its own, so trouble with one never keeps the other's files.
  const problems: string[] = [];
  for (const bucket of Object.keys(TABLES) as Bucket[]) {
    const problem = await purge(admin, bucket, due.filter((item) => item.bucket === bucket));
    if (problem) problems.push(`${bucket}: ${problem}`);
  }
  if (problems.length > 0) return fail('Could not delete everything', problems.join('. '));

  return Response.json({ deleted: due.length });
});

/** Deletes what is due in one bucket. Returns what went wrong, or null. */
async function purge(admin: SupabaseClient, bucket: Bucket, due: Due[]): Promise<string | null> {
  if (due.length === 0) return null;

  // Files first. If a later step fails, tomorrow's run finds the row again and finishes the job.
  const removed = await admin.storage.from(bucket).remove(due.map((item) => item.path));
  if (removed.error) return `files, ${removed.error.message}`;

  const ids = (forget: boolean) =>
    due.filter((item) => item.document_id && item.forget === forget).map((item) => item.document_id!);

  const forgotten = await admin.from(TABLES[bucket]).delete().in('id', ids(true));
  if (forgotten.error) return `rows, ${forgotten.error.message}`;

  const cleared = await admin
    .from(TABLES[bucket])
    .update({ path: null, file_name: null, size_bytes: null, delete_after: null })
    .in('id', ids(false));
  return cleared.error ? `clearing rows, ${cleared.error.message}` : null;
}
