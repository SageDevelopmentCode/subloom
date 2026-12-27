import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { env } from '@/lib/env';
import { COOKIE_OPTIONS } from '@/lib/supabase/cookies';
import type { Database } from '@mobile/types/database.types';

/** Acts as the signed-in person, so the database decides what they may see. Make a new one each time. */
export async function createClient() {
  const store = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookieOptions: COOKIE_OPTIONS,
    cookies: {
      getAll: () => store.getAll(),
      setAll(changed) {
        try {
          for (const { name, value, options } of changed) store.set(name, value, options);
          // eslint-disable-next-line no-restricted-syntax -- This happens on every page.
        } catch {
          // Pages can't write cookies. proxy.ts already refreshed the session, so nothing is lost.
        }
      },
    },
  });
}
