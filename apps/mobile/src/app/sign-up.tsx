import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthForm } from '@/components/auth-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function signUp(email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: Linking.createURL('/sign-in') },
    });
    if (error) return error.message;
    // No session means the address has to be confirmed first. Supabase answers the same way
    // when the address already has an account, so this can't reveal who is registered.
    if (!data.session) setSentTo(email);
    return null;
  }

  if (sentTo) {
    return (
      <ThemedView style={styles.fill}>
        <SafeAreaView style={styles.message}>
          <ThemedText type="subtitle">Check your email</ThemedText>
          <ThemedText themeColor="textSecondary">
            We sent a link to {sentTo}. Open it to confirm your account, then sign in.
          </ThemedText>
          <Link href="/sign-in" replace>
            <ThemedText type="linkPrimary">Go to sign in</ThemedText>
          </Link>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <AuthForm
      title="Create account"
      submitLabel="Create account"
      passwordType="new-password"
      onSubmit={signUp}
      footer={
        <Link href="/sign-in" replace>
          <ThemedText type="linkPrimary">Already have an account? Sign in</ThemedText>
        </Link>
      }
    />
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  message: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
});
