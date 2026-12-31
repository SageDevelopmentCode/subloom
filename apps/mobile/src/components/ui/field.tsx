import { createContext, use, useEffect, useRef, type ComponentRef, type PropsWithChildren, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { soft } from '@/lib/soft';

export type FieldTarget = { view: RefObject<ComponentRef<typeof View> | null>; focus?: () => void };

type FieldRegistry = { register: (name: string, target: FieldTarget) => () => void };

/** Lets a screen bring the first problem into view. `Screen` provides it. */
export const FieldRegistryContext = createContext<FieldRegistry | null>(null);

type FieldProps = PropsWithChildren<{
  /** Matches the key in the screen's form, so its error can be found and scrolled to. */
  name: string;
  label?: string;
  /** Short note on the same line as the label. */
  aside?: ReactNode;
  error?: string | null;
  /** Called instead of only scrolling, for fields that take the keyboard. */
  focus?: () => void;
}>;

/** A label, a control, and a spot under it for what needs fixing. */
export function Field({ name, label, aside, error, focus, children }: FieldProps) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const registry = use(FieldRegistryContext);
  const focusRef = useRef(focus);

  useEffect(() => {
    focusRef.current = focus;
  });
  const canFocus = !!focus;
  useEffect(
    () => registry?.register(name, { view, focus: canFocus ? () => focusRef.current?.() : undefined }),
    [registry, name, canFocus]
  );

  return (
    <Animated.View layout={LinearTransition.duration(180)}>
      <View ref={view} collapsable={false} style={styles.field}>
        {label && (
          <View style={styles.labelRow}>
            <Text type="label">{label}</Text>
            {typeof aside === 'string' ? (
              <Text type="small" style={styles.aside}>
                {aside}
              </Text>
            ) : (
              aside
            )}
          </View>
        )}
        {children}
        {error && <FieldError>{error}</FieldError>}
      </View>
    </Animated.View>
  );
}

export function FieldError({ children }: { children: string }) {
  return (
    <Animated.View
      entering={soft(FadeIn.duration(160))}
      exiting={FadeOut.duration(100)}
      accessibilityLiveRegion="polite"
      style={styles.error}>
      <Icon name="alert" size={18} color={Colors.danger} />
      <Text type="note" color="danger" style={styles.errorText}>
        {children}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: 10,
  },
  aside: { flexShrink: 1 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 4, paddingTop: 2 },
  errorText: { flex: 1 },
});
