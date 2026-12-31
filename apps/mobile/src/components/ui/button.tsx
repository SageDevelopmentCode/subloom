import { router, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Fonts, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';
import { useSettled } from '@/lib/use-settled';

type ButtonProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  /** Blocks more taps straight away. The spinner waits a moment, so quick saves don't flicker. */
  busy?: boolean;
  busyLabel?: string;
  /** What it did, such as "Saved". Shown with a check for the moment before the screen closes. */
  done?: string | null;
  disabled?: boolean;
  /** It takes something away. Only for a secondary one. */
  danger?: boolean;
  hint?: string;
  /** What it earns, at the end of the button. */
  badge?: { label: string; spoken: string };
  style?: StyleProp<ViewStyle>;
};

/** Sinks onto its own shadow when pressed. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  busy = false,
  busyLabel,
  done,
  disabled = false,
  danger = false,
  hint,
  badge,
  style,
}: ButtonProps) {
  const showBusy = useSettled(busy) && !done;
  const words = done || (showBusy && busyLabel ? busyLabel : label);
  const primary = kind === 'primary';
  const ink = primary ? Colors.white : danger ? Colors.danger : Colors.ink;
  const depth = primary ? 4 : 3;
  const edge = primary ? Colors.leafDark : Colors.secondaryLine;

  return (
    <Pressable
      onPressIn={haptics.press}
      onPress={onPress}
      disabled={busy || !!done || disabled}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${words}. ${badge.spoken}` : words}
      accessibilityHint={hint}
      accessibilityState={{ busy, disabled: busy || !!done || disabled }}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        pressed
          ? { transform: [{ translateY: 3 }] }
          : { boxShadow: `0 ${depth}px 0 ${edge}` },
        disabled && !busy && !done && styles.disabled,
        style,
      ]}>
      {showBusy && <ActivityIndicator color={ink} />}
      {done && (
        <Animated.View entering={soft(ZoomIn.duration(180))}>
          <Icon name="check" color={ink} strokeWidth={3.4} />
        </Animated.View>
      )}
      <Text style={[styles.label, { color: ink }, badge && styles.besideBadge]}>{words}</Text>
      {badge && (
        <View style={styles.badge}>
          <Text type="label" style={{ color: Colors.leafDark }} maxFontSizeMultiplier={1.4}>
            {badge.label}
          </Text>
        </View>
      )}
    </Pressable>
  );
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

type TextLinkProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /** Works as on `Button`. */
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
};

/** A quiet choice. Underlined on its own, or with an icon beside it. */
export function TextLink({ label, onPress, icon, busy = false, busyLabel, disabled = false }: TextLinkProps) {
  const showBusy = useSettled(busy);
  const words = showBusy && busyLabel ? busyLabel : label;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={haptics.select}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={words}
      accessibilityState={{ busy, disabled: busy || disabled }}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.55 }]}>
      {showBusy ? <ActivityIndicator color={Colors.leaf} /> : icon && <Icon name={icon} size={20} color={Colors.leaf} />}
      <View style={[styles.linkLabel, !icon && styles.underline]}>
        <Text type="label" color="leaf" maxFontSizeMultiplier={1.4}>
          {words}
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
  besideBadge: { flex: 1, textAlign: 'left' },
  badge: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: Colors.sun },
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
