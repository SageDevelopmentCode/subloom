'use server';

import { report } from '@/lib/report';
import { requireAdmin } from '@/lib/require-admin';

/** For errors that only happen in the browser, which can't report them itself. */
export async function reportFromBrowser(message: string, path: string) {
  await requireAdmin();
  await report({ message: String(message).slice(0, 1000) }, `showing ${String(path).slice(0, 80)} in the browser`);
}
