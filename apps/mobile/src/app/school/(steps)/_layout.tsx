import { Stack, usePathname } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/button';
import { GardenProgress } from '@/components/ui/garden-progress';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth } from '@/constants/theme';
import { progressAt, STEPS } from '@/lib/questions';
import { useSession } from '@/lib/session';

/** The back button and flowers stay put while the questions slide past underneath. */
export default function StepsLayout() {
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const now = progressAt(account, usePathname());
  // While another screen slides over this one the path is no longer a question. Keep showing the last.
  const [shown, setShown] = useState(now ?? { step: 1, part: 0 });
  if (now && (now.step !== shown.step || now.part !== shown.part)) setShown(now);
  const { step, part } = now ?? shown;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <BackButton fallback="/school/checklist" />
        <View style={styles.progress}>
          <GardenProgress step={step} part={part} />
        </View>
        <Text type="smallHeavy" color="muted" maxFontSizeMultiplier={1.2} accessible={false}>
          {step} of {STEPS.length}
        </Text>
      </View>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.cream },
  header: {
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    paddingHorizontal: Gutter,
    paddingBottom: 10,
  },
  progress: { flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
});
