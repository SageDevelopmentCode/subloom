import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KnownSent } from '@/components/match/known-sent';
import { StepsHeader } from '@/components/ui/steps-header';
import { Colors } from '@/constants/theme';
import { KnownDraftProvider } from '@/lib/known-draft';
import { usePathStep } from '@/lib/use-path-step';

const PATHS = ['/bench/add', '/bench/add/knows', '/bench/add/check', '/bench/add/send'];

/**
 * Someone the school trusts already, one question at a time. They sign up like everyone, and then skip the
 * interview and the visit.
 */
export default function AddLayout() {
  const insets = useSafeAreaInsets();
  const step = usePathStep(PATHS);
  const [sent, setSent] = useState<string | null>(null);

  if (sent) return <KnownSent name={sent} onAgain={() => router.replace('/bench/add')} />;
  return (
    <KnownDraftProvider onSent={setSent}>
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <StepsHeader step={step} steps={PATHS.length} fallback="/home" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
      </View>
    </KnownDraftProvider>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.cream } });
