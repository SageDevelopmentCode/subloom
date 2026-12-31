import { useEffect, useEffectEvent, useRef, type PropsWithChildren } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Gutter, MaxFormWidth, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { soft } from '@/lib/soft';

type SheetProps = PropsWithChildren<{
  open: boolean;
  title: string;
  onClose: () => void;
  /** Runs once the sheet is fully gone. iOS can't open a system picker before that. */
  onClosed?: () => void;
}>;

/** Slides up from the bottom. Tapping outside, swiping back or Close all put it away. */
export function Sheet({ open, title, onClose, onClosed, children }: SheetProps) {
  const insets = useSafeAreaInsets();

  // Only iOS reports the end of the closing animation. On Android the screen underneath takes a moment
  // to become active again, and the keyboard would not come up before that.
  const wasOpen = useRef(open);
  const closed = useEffectEvent(() => onClosed?.());
  useEffect(() => {
    const closing = wasOpen.current && !open;
    wasOpen.current = open;
    if (Platform.OS === 'ios' || !closing) return;
    const timer = setTimeout(closed, 250);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onDismiss={onClosed}
      onRequestClose={onClose}>
      <View style={styles.fill} accessibilityViewIsModal>
        <Animated.View entering={soft(FadeIn)} style={styles.shade}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View
          entering={soft(SlideInDown.duration(260))}
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.grip} />
          <Text type="title">{title}</Text>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

type SheetOptionsProps = { options: { label: string; icon: IconName; onPress: () => void }[] };

export function SheetOptions({ options }: SheetOptionsProps) {
  return (
    <View style={styles.options}>
      {options.map((option) => (
        <Pressable
          key={option.label}
          onPressIn={haptics.press}
          onPress={option.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.option, pressed && { backgroundColor: Colors.selected }]}>
          <Icon name={option.icon} size={24} color={Colors.leaf} />
          <Text type="strong" style={styles.optionLabel}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

type PickerSheetProps<T extends string> = {
  open: boolean;
  title: string;
  options: readonly (readonly [T, string])[];
  selected: T | null;
  onPick: (value: T) => void;
  onClose: () => void;
  /** After it has slid away, when the keyboard can come up again. */
  onClosed?: () => void;
};

/** A long list to choose one thing from. */
export function PickerSheet<T extends string>({ open, title, options, selected, onPick, onClose, onClosed }: PickerSheetProps<T>) {
  const start = Math.max(0, options.findIndex(([value]) => value === selected) - 2) * ROW;
  return (
    <Sheet open={open} title={title} onClose={onClose} onClosed={onClosed}>
      <ScrollView style={styles.list} contentOffset={{ x: 0, y: start }}>
        {options.map(([value, label]) => {
          const on = value === selected;
          return (
            <Pressable
              key={value}
              onPress={() => {
                haptics.select();
                onPick(value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.row, (pressed || on) && { backgroundColor: Colors.selected }]}>
              <Text type={on ? 'strong' : 'lead'} style={styles.optionLabel}>
                {label}
              </Text>
              {on && <Icon name="check" color={Colors.leaf} strokeWidth={3} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

/** For parts of the app that are drawn but not built. */
export function NotReadySheet({ topic, onClose }: { topic: { title: string; body: string } | null; onClose: () => void }) {
  return (
    <Sheet open={!!topic} title={topic?.title ?? ''} onClose={onClose}>
      <Text type="lead">{topic?.body}</Text>
      <Button label="Got it" onPress={onClose} />
    </Sheet>
  );
}

const ROW = 52;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(34, 48, 31, 0.45)' },
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxFormWidth,
    gap: 14,
    paddingTop: 10,
    paddingHorizontal: Gutter,
    borderTopLeftRadius: Radius.big,
    borderTopRightRadius: Radius.big,
    backgroundColor: Colors.cream,
  },
  grip: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: Colors.secondaryLine },
  options: { gap: 10 },
  option: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: Colors.line,
    borderRadius: Radius.tile,
    backgroundColor: Colors.white,
  },
  optionLabel: { flex: 1 },
  list: { maxHeight: ROW * 7.5 },
  row: {
    minHeight: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
  },
});
