// Deletes an account for good: its files first, then everything else. What the team still has to read about it is
// kept by the prepare_account_deletion() database function.
import type { open } from './mail.ts';

type Open = Awaited<ReturnType<typeof open>>;

/** Storage takes this many at once. */
const MOST = 100;

/** Returns null once it is gone, or the hint for the app. What went wrong is reported already. */
export async function removeAccount({ admin, report }: Pick<Open, 'admin' | 'report'>, person: string, place: string): Promise<string | null> {
  const { data, error } = await admin.rpc('prepare_account_deletion', { person });
  if (error) {
    // A hint means it has to wait, and the person is told why.
    if (error.hint && error.code === 'P0001') return error.hint;
    await report(place, error.message, error.code);
    return 'try_again';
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
        return 'try_again';
      }
    }
  }

  const gone = await admin.auth.admin.deleteUser(person);
  if (gone.error) {
    await report(place, gone.error.message, gone.error.code);
    return 'try_again';
  }
  return null;
}
