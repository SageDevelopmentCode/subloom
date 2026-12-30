import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { PetalBurst } from '@/components/art/petals';
import type { Flower } from '@/components/bench/flowers';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { useLargeText } from '@/lib/use-large-text';

export type Step = { label: string; icon: IconName; state: 'done' | 'now' | 'next' };

type TrackProps = {
  steps: readonly Step[];
  /** Opens on the last step once everything is done. */
  flower?: Flower;
  /** It opens while they look. */
  blooms?: boolean;
};

const SPOKEN = { done: 'Done', now: 'Now', next: 'Later' };

/** Three steps from one side to the other, and where it is now. Under each other when text is large. */
export function Track({ steps, flower, blooms = false }: TrackProps) {
  const largeText = useLargeText();
  return (
    <Card style={[styles.card, largeText && styles.stacked]} accessible accessibilityLabel={steps.map(({ label, state }) => `${label}: ${SPOKEN[state]}`).join('. ')}>
      {steps.map(({ label, icon, state }, i) => {
        const last = i === steps.length - 1;
        return (
          <View key={label} style={largeText ? styles.line : styles.step}>
            {!last && !largeText && <View style={[styles.road, state === 'done' && styles.walked]} />}
            {last && state === 'done' && flower ? (
              <Blooming flower={flower} moves={blooms} />
            ) : (
              <View style={[styles.spot, state === 'done' ? styles.done : state === 'now' ? styles.now : styles.next]}>
                <Icon name={state === 'done' ? 'check' : icon} size={22} strokeWidth={state === 'done' ? 3.4 : 2.4} color={state === 'done' ? Colors.white : state === 'now' ? Colors.waitInk : Colors.idleInk} />
              </View>
            )}
            <Text type="smallHeavy" color={state === 'next' ? 'muted' : 'ink'} style={!largeText && styles.center}>
              {label}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

function Blooming({ flower: { art: Art, soft }, moves }: { flower: Flower; moves: boolean }) {
  const still = useReducedMotion();
  const [move] = useState(moves && !still);
  const size = useSharedValue(move ? 0 : 1);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!move) return;
    size.set(withDelay(420, withTiming(1, { duration: 560, easing: Easing.out(Easing.back(2.2)) })));
    const timer = setTimeout(() => setOpen(true), 620);
    return () => clearTimeout(timer);
  }, [move, size]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(size.get(), 0.01) }] }));
  return (
    <View style={[styles.spot, { backgroundColor: soft }]}>
      <Animated.View style={style}>
        <Art width={44} height={44} />
      </Animated.View>
      {open && <PetalBurst count={7} spread={0.42} from={{ x: 23, y: 23 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', paddingVertical: 18, paddingHorizontal: 8, zIndex: 1 },
  stacked: { flexDirection: 'column', gap: 12, paddingHorizontal: 16 },
  step: { flex: 1, alignItems: 'center', gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  center: { textAlign: 'center' },
  road: { position: 'absolute', top: 21, left: '50%', width: '100%', height: 4, backgroundColor: Colors.track },
  walked: { backgroundColor: Colors.leafBright },
  spot: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23 },
  done: { backgroundColor: Colors.leaf },
  now: { backgroundColor: Colors.sun, borderWidth: 2.5, borderColor: Colors.gold },
  next: { backgroundColor: Colors.idle },
});
