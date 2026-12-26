import { Pressable, StyleSheet } from 'react-native';

import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

type SelectFieldProps = {
  name: string;
  label: string;
  value: string | null;
  placeholder: string;
  error?: string | null;
  hint?: string;
  onPress: () => void;
};

/** Looks like a text field, but opens a list. */
export function SelectField({ name, label, value, placeholder, error, hint, onPress }: SelectFieldProps) {
  return (
    <Field name={name} label={label} error={error}>
      <Pressable
        onPressIn={haptics.press}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${value ?? 'Not picked'}${error ? `. ${error}` : ''}`}
        accessibilityHint={hint}
        style={({ pressed }) => [
          styles.box,
          !!error && { borderColor: Colors.danger },
          pressed && { backgroundColor: Colors.selected },
        ]}>
        <Text type="strong" color={value ? 'ink' : 'idleInk'} style={styles.value} maxFontSizeMultiplier={1.6}>
          {value ?? placeholder}
        </Text>
        <Icon name="down" size={18} strokeWidth={2.8} />
      </Pressable>
    </Field>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
  },
  value: { flex: 1 },
});
