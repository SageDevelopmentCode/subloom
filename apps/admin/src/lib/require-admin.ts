import 'server-only';

import { redirect } from 'next/navigation';
import { cache } from 'react';

import { createClient } from '@/lib/supabase/server';

/** How far someone has got: signed out, on the team but missing the authenticator, or in. */
export const getAccess = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return { state: 'signed-out' } as const;

  const { data: row, error } = await supabase.from('admins').select('user_id').eq('user_id', claims.sub).maybeSingle();
  if (error) throw error;
  if (!row) return { state: 'not-on-team' } as const;

  const person = { supabase, userId: claims.sub, email: claims.email ?? '' };
  return { state: claims.aal === 'aal2' ? 'in' : 'needs-authenticator', ...person } as const;
});

/** Call this first in every page, route and action. The database checks the same thing again. */
export async function requireAdmin() {
  const access = await getAccess();
  if (access.state === 'in') return access;
  redirect(access.state === 'needs-authenticator' ? '/sign-in/authenticator' : '/sign-in');
}
