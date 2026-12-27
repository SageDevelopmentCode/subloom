import 'server-only';

import { createClient } from '@supabase/supabase-js';

import type { Database } from '@mobile/types/database.types';

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy apps/web/.env.example to apps/web/.env.local, fill it in, and restart.`);
  return value;
}

/** Nobody signs in here. The key in their link is all the database goes by. */
export function anonymous() {
  return createClient<Database>(need('SUPABASE_URL'), need('SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** True for the database on this computer. */
export function isTest(): boolean {
  return ['127.0.0.1', 'localhost'].includes(new URL(need('SUPABASE_URL')).hostname);
}
