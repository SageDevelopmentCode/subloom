import { useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';

export const CODE_LENGTH = 6;

export type CodeInputHandle = {
  focus: () => void;
  /** Shakes, buzzes and takes the cursor back for another go. */
  reject: () => void;
};

type CodeInputProps = {
  label: string;
  value: string;
  onChange: (code: string) => void;
  status: 'idle' | 'checking' | 'accepted';
  error?: string | null;
  /** Called once the last digit is in, whether typed, pasted or filled in by the phone. */
  onComplete: (code: string) => void;
  autoFocus?: boolean;
  ref?: Ref<CodeInputHandle>;
};

/** Six boxes drawn over one real input, so paste and autofill work as people expect. */
export function CodeInput({
  label,
  value: code,
  onChange,
  status,
  error,
  onComplete,
  autoFocus,
  ref,
}: CodeInputProps) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const shift = useSharedValue(0);

  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    reject() {
      shift.value = withSequence(
        withTiming(-9, { duration: 50 }),
        withRepeat(withTiming(9, { duration: 80 }), 3, true),
        withTiming(0, { duration: 50 })
      );
      haptics.error();
      input.current?.focus();
    },
  }));

  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));

  function change(text: string) {
    if (status !== 'idle') return;
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (digits === code) return;
    onChange(digits);
    if (digits.length === CODE_LENGTH) onComplete(digits);
  }

  return (
    <Field
      name="code"
      label={label}
      error={error}
      focus={() => input.current?.focus()}
      aside={
        status === 'checking' ? (
          <Animated.View entering={soft(FadeIn.delay(200))} style={styles.status}>
            <ActivityIndicator size="small" color={Colors.leaf} />
            <Text type="small">Checking</Text>
          </Animated.View>
        ) : status === 'accepted' ? (
          <View style={styles.status}>
            <Icon name="check" size={16} strokeWidth={3} color={Colors.leaf} />
            <Text type="smallHeavy" color="leaf">
              That is it
            </Text>
          </View>
        ) : undefined
      }>
      <Animated.View style={shake}>
        <View style={styles.boxes} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const active = focused && status === 'idle' && i === Math.min(code.length, CODE_LENGTH - 1);
            return (
              <View
                key={i}
                style={[
                  styles.box,
                  active && styles.active,
                  !!error && styles.wrong,
                  status === 'accepted' && styles.accepted,
                ]}>
                {code[i] ? (
                  <Text style={styles.digit} maxFontSizeMultiplier={1.3}>
                    {code[i]}
                  </Text>
                ) : (
                  active && <Caret />
                )}
              </View>
            );
          })}
        </View>
        <TextInput
          ref={input}
          value={code}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          caretHidden
          accessibilityLabel={`${label}, ${CODE_LENGTH} digits`}
          accessibilityValue={{ text: code.split('').join(' ') }}
          style={styles.input}
        />
      </Animated.View>
    </Field>
  );
}

function Caret() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0, { duration: 550 }), -1, true);
  }, [opacity]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.caret, blink]} />;
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
  },
  active: { borderColor: Colors.leaf, boxShadow: `0 0 0 3px ${Colors.mint}` },
  wrong: { borderColor: Colors.danger },
  accepted: { borderColor: Colors.leaf, backgroundColor: Colors.selected },
  digit: { fontFamily: Fonts.bold, fontSize: 21, lineHeight: 27 },
  caret: { width: 2, height: 24, borderRadius: 1, backgroundColor: Colors.leaf },
  // On top and see-through, not hidden, so taps, long-press paste and autofill all reach it.
  input: { ...StyleSheet.absoluteFill, color: 'transparent', fontSize: 1, textAlign: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
