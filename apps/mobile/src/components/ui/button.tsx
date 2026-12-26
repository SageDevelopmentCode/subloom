import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type ButtonProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  /** Blocks more taps straight away. The spinner waits a moment, so quick saves don't flicker. */
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  hint?: string;
  style?: StyleProp<ViewStyle>;
};

/** Sinks onto its own shadow when pressed. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  busy = false,
  busyLabel,
  disabled = false,
  hint,
  style,
}: ButtonProps) {
  const showBusy = useSettled(busy, 200);
  const primary = kind === 'primary';
  const ink = primary ? Colors.white : Colors.ink;
  const depth = primary ? 4 : 3;
  const edge = primary ? Colors.leafDark : Colors.secondaryLine;

  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={showBusy && busyLabel ? busyLabel : label}
      accessibilityHint={hint}
      accessibilityState={{ busy, disabled: busy || disabled }}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        pressed
          ? { transform: [{ translateY: 3 }] }
          : { boxShadow: `0 ${depth}px 0 ${edge}` },
        disabled && !busy && styles.disabled,
        style,
      ]}>
      {showBusy && <ActivityIndicator color={ink} />}
      <Text style={[styles.label, { color: ink }]}>{showBusy && busyLabel ? busyLabel : label}</Text>
    </Pressable>
  );
}

/** True only once `value` has been true for `delay` ms. */
function useSettled(value: boolean, delay: number) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setSettled(true), delay);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [value, delay]);
  return value && settled;
}

/** Goes back, or to `fallback` when this screen was opened first. */
export function BackButton({ fallback }: { fallback: Href }) {
  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Back"
      style={({ pressed }) => [
        styles.back,
        pressed ? { transform: [{ translateY: 2 }] } : { boxShadow: `0 2px 0 ${Colors.line}` },
      ]}>
      <Icon name="back" />
    </Pressable>
  );
}

type TextLinkProps = { label: string; onPress: () => void; icon?: IconName; disabled?: boolean };

/** A quiet choice. Underlined on its own, or with an icon beside it. */
export function TextLink({ label, onPress, icon, disabled }: TextLinkProps) {
  return (
    <Pressable
      onPress={onPress}
      onPressIn={haptics.select}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.55 }]}>
      {icon && <Icon name={icon} size={20} color={Colors.leaf} />}
      <View style={[styles.linkLabel, !icon && styles.underline]}>
        <Text type="label" color="leaf" maxFontSizeMultiplier={1.4}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginBottom: 4,
    borderWidth: 2,
    borderRadius: Radius.pill,
  },
  primary: { backgroundColor: Colors.leaf, borderColor: Colors.leafDark },
  secondary: { minHeight: 50, backgroundColor: Colors.white, borderColor: Colors.secondaryLine },
  disabled: { opacity: 0.6 },
  label: { fontFamily: Fonts.heavy, fontSize: 17, lineHeight: 23, textAlign: 'center', flexShrink: 1 },
  back: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  link: {
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 8,
  },
  linkLabel: { flexShrink: 1 },
  underline: { borderBottomWidth: 3, borderBottomColor: Colors.leafSoft },
});
