// Deletes the account of whoever asks, for good: their files first, then everything else. What the team still
// has to read about them is kept by the prepare_account_deletion() database function.
import { open, refuse } from '../_shared/mail.ts';

/** Storage takes this many at once. */
const MOST = 100;

Deno.serve(async (request) => {
  if (request.method !== 'POST') return refuse('not_allowed', 405);
  const { admin, report, user } = await open(request);
  if (!user) return refuse('signed_out', 401);

  const place = 'deleting an account';
  const { data, error } = await admin.rpc('prepare_account_deletion', { person: user.id });
  if (error) {
    await report(place, error.message, error.code);
    return refuse('try_again', 500);
  }

  // Files first. Once the account is gone, nothing says whose they were. If a later part fails, they can
  // press the button again and it goes on from there.
  const files = data as { bucket: string; path: string }[];
  for (const bucket of new Set(files.map((file) => file.bucket))) {
    const paths = files.filter((file) => file.bucket === bucket).map((file) => file.path);
    for (let from = 0; from < paths.length; from += MOST) {
      const removed = await admin.storage.from(bucket).remove(paths.slice(from, from + MOST));
      if (removed.error) {
        await report(place, `files in ${bucket}, ${removed.error.message}`);
        return refuse('try_again', 500);
      }
    }
  }

  const gone = await admin.auth.admin.deleteUser(user.id);
  if (gone.error) {
    await report(place, gone.error.message, gone.error.code);
    return refuse('try_again', 500);
  }
  return Response.json({ ok: true });
});
