import type { Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/button';
import { GardenProgress } from '@/components/ui/garden-progress';
import { Text } from '@/components/ui/text';
import { Gutter, MaxFormWidth } from '@/constants/theme';

type StepsHeaderProps = {
  step: number;
  /** How much of this step is behind them, from 0 to 1. */
  part?: number;
  steps: number;
  /** Where Back goes when nothing is behind this page. */
  fallback: Href;
};

/** The back button and the flowers. A layout shows it, so it stays put while the questions slide past underneath. */
export function StepsHeader({ step, part, steps, fallback }: StepsHeaderProps) {
  return (
    <View style={styles.header}>
      <BackButton fallback={fallback} />
      <View style={styles.progress}>
        <GardenProgress step={step} part={part} steps={steps} />
      </View>
      <Text type="smallHeavy" color="muted" maxFontSizeMultiplier={1.2} accessible={false}>
        {step} of {steps}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
