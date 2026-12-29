import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { clampRate, RATE_MAX, RATE_MIN, SHIFTS, shiftPay } from '@/lib/rate';

type RateStepperProps = { rate: number; onChange: (rate: number) => void; /** Without what a usual shift pays, where the hours are known. */ plain?: boolean };

/** Dollars an hour, a dollar at a time. Holding a button keeps it going. What a shift pays follows along. */
export function RateStepper({ rate, onChange, plain = false }: RateStepperProps) {
  const latest = useRef(rate);
  const running = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => {
    latest.current = rate;
  }, [rate]);
  useEffect(() => () => clearInterval(running.current), []);

  function step(by: 1 | -1) {
    const next = clampRate(latest.current + by);
    if (next === latest.current) return stop();
    latest.current = next;
    haptics.select();
    onChange(next);
  }
  function hold(by: 1 | -1) {
    stop();
    step(by);
    running.current = setInterval(() => step(by), 85);
  }
  function stop() {
    clearInterval(running.current);
  }

  return (
    <Card style={styles.card}>
      <View
        style={styles.stepper}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Hourly rate"
        accessibilityValue={{ text: `${rate} dollars an hour` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        <StepButton icon="minus" off={rate <= RATE_MIN} onPress={() => step(-1)} onHold={() => hold(-1)} onRelease={stop} />
        <View style={styles.amount}>
          <Text style={styles.dollars} maxFontSizeMultiplier={1.2}>
            ${rate}
          </Text>
          <Text type="note">an hour</Text>
        </View>
        <StepButton icon="plus" off={rate >= RATE_MAX} onPress={() => step(1)} onHold={() => hold(1)} onRelease={stop} />
      </View>
      {!plain && (
        <View style={styles.shifts}>
          {SHIFTS.map(({ label, hours }) => (
            <View key={label} style={styles.shift} accessible accessibilityLabel={`${label}, ${hours} hours, ${shiftPay(rate, hours)}`}>
              <Text type="strong" style={styles.pay} maxFontSizeMultiplier={1.3}>
                {shiftPay(rate, hours)}
              </Text>
              <Text type="small" style={styles.center} maxFontSizeMultiplier={1.4}>
                {label}
                {'\n'}
                {hours} hours
              </Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

type StepButtonProps = {
  icon: 'minus' | 'plus';
  /** At the end of the range. */
  off: boolean;
  onPress: () => void;
  onHold: () => void;
  onRelease: () => void;
};

function StepButton({ icon, off, onPress, onHold, onRelease }: StepButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onHold}
      delayLongPress={320}
      onPressOut={onRelease}
      hitSlop={6}
      style={({ pressed }) => [
        styles.step,
        off && { opacity: 0.4 },
        pressed ? { transform: [{ translateY: 3 }], backgroundColor: Colors.selected } : { boxShadow: `0 3px 0 ${Colors.secondaryLine}` },
      ]}>
      <Icon name={icon} size={26} color={Colors.leaf} strokeWidth={3} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 18, paddingVertical: 20 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: {
    width: 62,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.secondaryLine,
    borderRadius: 31,
    backgroundColor: Colors.white,
  },
  amount: { flex: 1, alignItems: 'center' },
  // Baloo sits high in its line, so this brings the number level with the buttons.
  dollars: { fontFamily: Fonts.display, fontSize: 54, lineHeight: 64, letterSpacing: -1.5, color: Colors.ink, paddingTop: 8, marginBottom: -6 },
  shifts: { flexDirection: 'row', gap: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: Colors.lineSoft },
  shift: { flex: 1, alignItems: 'center', gap: 2 },
  pay: { fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center' },
});
