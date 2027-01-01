'use server';

import { report } from '@/lib/report';
import { anonymous } from '@/lib/supabase';
import { isToken } from '@/lib/token';

import type { State } from './stop-it';

/** Stops the change, or closes the account when it happened already. Our team calls after that. */
export async function notMe(token: string): Promise<State | 'failed'> {
  if (!isToken(String(token))) return 'gone';
  const { data, error } = await anonymous().rpc('not_me', { key: token });
  if (error) {
    await report(error, 'stopping a change of email');
    return 'failed';
  }
  return data as State;
}
