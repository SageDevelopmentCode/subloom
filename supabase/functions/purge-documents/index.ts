// Deletes the ID photos and papers whose time is up. Runs once a day from pg_cron.
// The rules for what is due live in the documents_to_purge() database function.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const BUCKET = 'school-documents';

type Due = { document_id: string | null; path: string; forget: boolean };

Deno.serve(async (request) => {
  const secret = Deno.env.get('PURGE_SECRET');
  if (!secret || request.headers.get('x-purge-secret') !== secret) {
    return Response.json({ error: 'Not allowed' }, { status: 401 });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data, error } = await admin.rpc('documents_to_purge');
  if (error) return fail('Could not list files', error.message);
  const due = data as Due[];
  if (due.length === 0) return Response.json({ deleted: 0 });

  // Files first. If a later step fails, tomorrow's run finds the row again and finishes the job.
  const removed = await admin.storage.from(BUCKET).remove(due.map((item) => item.path));
  if (removed.error) return fail('Could not delete files', removed.error.message);

  const ids = (forget: boolean) =>
    due.filter((item) => item.document_id && item.forget === forget).map((item) => item.document_id!);

  const forgotten = await admin.from('school_documents').delete().in('id', ids(true));
  if (forgotten.error) return fail('Could not delete rows', forgotten.error.message);

  const cleared = await admin
    .from('school_documents')
    .update({ path: null, file_name: null, size_bytes: null, delete_after: null })
    .in('id', ids(false));
  if (cleared.error) return fail('Could not clear rows', cleared.error.message);

  return Response.json({ deleted: due.length });
});

function fail(what: string, why: string) {
  console.error(what, why);
  return Response.json({ error: what }, { status: 500 });
}
