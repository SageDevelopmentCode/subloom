import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getAccess } from '@/lib/require-admin';

import { CodeForm } from './code-form';
import { SetupForm } from './setup-form';

export const metadata: Metadata = { title: 'Authenticator' };

export default async function AuthenticatorPage() {
  const access = await getAccess();
  if (access.state === 'in') redirect('/');
  if (access.state !== 'needs-authenticator') redirect('/sign-in');

  const { data, error } = await access.supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp.length > 0 ? <CodeForm title="One more code" lead="Open your authenticator app and type the code for Subloom." /> : <SetupForm />;
}
