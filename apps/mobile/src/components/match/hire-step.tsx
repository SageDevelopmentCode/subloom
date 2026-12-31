import type { ComponentType, PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Opened } from '@/components/match/hire-path';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';

type HireStepCardProps = PropsWithChildren<{
  number: number;
  title: string;
  /** What is true now that it is done. Null until then. */
  done: string | null;
  /** Its number turns into this. */
  flower: ComponentType<{ width: number; height: number }>;
  /** It was only just finished, so the flower opens now. */
  opening: boolean;
  open: boolean;
  onPress: () => void;
}>;

/** One of the last things to do. Open, it says how. Done, it folds up to one line that says what they told us. */
export function HireStepCard({ number, title, done, flower, opening, open, onPress, children }: HireStepCardProps) {
  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[styles.card, done && !open ? styles.done : open ? styles.now : styles.later]}>
      <Pressable
        onPressIn={haptics.select}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Step ${number}${done ? ', finished' : ''}. ${done ?? title}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.top, pressed && { opacity: 0.6 }]}>
        <View style={styles.mark}>
          {done ? (
            <Opened art={flower} move={opening} size={MARK} />
          ) : (
            <View style={[styles.number, open && styles.numberNow]}>
              <Text type="strong" style={{ color: open ? Colors.white : Colors.muted }} maxFontSizeMultiplier={1.1}>
                {number}
              </Text>
            </View>
          )}
        </View>
        <Text type="strong" style={styles.fill}>
          {done && !open ? done : title}
        </Text>
        {done && !open ? <Icon name="check" size={20} strokeWidth={3.2} color={Colors.leaf} /> : !open && <Icon name="down" size={18} color={Colors.field} />}
      </Pressable>
      {open && (
        <Animated.View entering={soft(FadeIn.duration(200))} style={styles.body}>
          {children}
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** What to do, in order. */
export function HowTo({ steps }: { steps: readonly string[] }) {
  return (
    <View style={styles.steps}>
      {steps.map((step, i) => (
        <View key={step} style={styles.step} accessible>
          <View style={styles.bullet}>
            <Text type="smallHeavy" style={{ color: Colors.doneInk }} maxFontSizeMultiplier={1.2}>
              {String.fromCharCode(97 + i)}
            </Text>
          </View>
          <Text type="lead" style={styles.fill}>
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}

const MARK = 38;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { borderWidth: 2, borderRadius: Radius.card },
  now: { borderColor: Colors.leaf, backgroundColor: Colors.white, boxShadow: `0 4px 0 ${Colors.leaf}` },
  done: { borderColor: Colors.mintEdge, backgroundColor: Colors.selected },
  later: { borderColor: Colors.line, backgroundColor: Colors.white },
  top: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
  mark: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  number: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: Colors.idle },
  numberNow: { backgroundColor: Colors.leaf },
  body: { gap: 14, paddingHorizontal: 16, paddingBottom: 14 },
  steps: { gap: 11 },
  step: { flexDirection: 'row', gap: 11 },
  bullet: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: Colors.done },
});
