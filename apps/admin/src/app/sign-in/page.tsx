import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getAccess } from '@/lib/require-admin';

import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage() {
  const access = await getAccess();
  if (access.state === 'in') redirect('/');
  if (access.state === 'needs-authenticator') redirect('/sign-in/authenticator');
  return <SignInForm />;
}
