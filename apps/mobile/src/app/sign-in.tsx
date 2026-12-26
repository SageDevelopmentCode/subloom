import { Link } from 'expo-router';

import { AuthForm } from '@/components/auth-form';
import { ThemedText } from '@/components/themed-text';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  // On success the root layout notices the new session and swaps in the app.
  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error?.message ?? null;
  }

  return (
    <AuthForm
      title="Sign in"
      submitLabel="Sign in"
      passwordType="current-password"
      onSubmit={signIn}
      footer={
        <Link href="/sign-up" replace>
          <ThemedText type="linkPrimary">New here? Create an account</ThemedText>
        </Link>
      }
    />
  );
}
