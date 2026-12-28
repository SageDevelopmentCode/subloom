import { Stack, usePathname } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StepsHeader } from '@/components/ui/steps-header';
import { Colors } from '@/constants/theme';
import type { Side } from '@/lib/account';
import { STEPS } from '@/lib/flow';
import { schoolFlow } from '@/lib/questions';
import { useSession } from '@/lib/session';
import { subFlow } from '@/lib/sub-questions';

/** The back button and flowers stay put while the questions slide past underneath. */
export function StepsLayout({ side }: { side: Side }) {
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const { progressAt } = side === 'sub' ? subFlow : schoolFlow;
  const now = progressAt(account, usePathname());
  // While another screen slides over this one the path is no longer a question. Keep showing the last.
  const [shown, setShown] = useState(now ?? { step: 1, part: 0 });
  if (now && (now.step !== shown.step || now.part !== shown.part)) setShown(now);
  const { step, part } = now ?? shown;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StepsHeader step={step} part={part} steps={STEPS.length} fallback={`/${side}/checklist`} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.cream } });
