import { Stack, usePathname } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StepsHeader } from '@/components/ui/steps-header';
import { Colors } from '@/constants/theme';
import { STEPS } from '@/lib/back-in';

const PLACES: Record<string, { step: number; part: number }> = {
  '/back-in/old': { step: 1, part: 0 },
  '/back-in/new': { step: 2, part: 0 },
  '/back-in/code': { step: 2, part: 0.5 },
  '/back-in/id': { step: 3, part: 0 },
  '/back-in/selfie': { step: 4, part: 0 },
  '/back-in/send': { step: 4, part: 0.7 },
};

/** The back button and the flowers stay put while the steps slide past underneath. */
export default function BackInSteps() {
  const insets = useSafeAreaInsets();
  const now = PLACES[usePathname()];
  // While another screen slides over this one the path is no longer a step. Keep showing the last.
  const [shown, setShown] = useState(now ?? PLACES['/back-in/old']);
  if (now && now !== shown) setShown(now);
  const { step, part } = now ?? shown;
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StepsHeader step={step} part={part} steps={STEPS} fallback="/sign-in" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.cream } });
