import { Pressable, StyleSheet, View } from 'react-native';

import { SmallPath } from '@/components/match/hire-path';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Gutter } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { Match } from '@/lib/match';
import { openNext } from '@/lib/open-next';
import { buttonOf, nextOf, stepsOf } from '@/lib/steps';
import { useStepMoment } from '@/lib/use-step-moment';

/** Under the name: a flower for each finished step. A new one opens here. */
export function StepsLine({ match, userId }: { match: Match; userId: string }) {
  const { shown, opening } = useStepMoment(userId, match);
  const { length } = stepsOf(match);
  return (
    <View style={styles.steps}>
      <SmallPath key={shown} done={shown} of={length} opening={opening} size={20} />
      <Text type="small" maxFontSizeMultiplier={1.3} numberOfLines={1}>{`${shown} of ${length} steps`}</Text>
    </View>
  );
}

type NextBarProps = { match: Match; now: number; onMore: () => void };

/** One slim line over the messages: the next thing and its button. Tapping the words explains it. */
export function NextBar({ match, now, onMore }: NextBarProps) {
  const next = nextOf(match, now);
  if (!next) return null;
  const button = buttonOf(match, now);

  return (
    <View style={[styles.bar, next.yours && styles.yours]}>
      <Pressable
        onPressIn={haptics.select}
        onPress={onMore}
        accessibilityRole="button"
        accessibilityLabel={`${next.yours ? 'Your turn. ' : ''}${next.title}`}
        accessibilityHint="Says more about this step"
        style={({ pressed }) => [styles.words, pressed && { opacity: 0.6 }]}>
        <Text type="bodyBold" numberOfLines={2} style={styles.title} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.6}>
          {next.title}
        </Text>
        <Icon name="down" size={16} strokeWidth={2.8} color={Colors.leaf} />
      </Pressable>
      {button && <Button label={button.label} style={styles.button} onPress={() => openNext(match, next, button) || onMore()} />}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 3, zIndex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 5, paddingHorizontal: Gutter, borderTopWidth: 1.5, borderTopColor: Colors.line },
  yours: { backgroundColor: Colors.selected },
  words: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flexShrink: 1 },
  button: { minHeight: 44, paddingVertical: 5, paddingHorizontal: 18 },
});
