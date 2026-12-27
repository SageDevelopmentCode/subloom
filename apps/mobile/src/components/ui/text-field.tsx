import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps, type TextInputSubmitEditingEvent } from 'react-native';

import { Field } from '@/components/ui/field';
import { Colors, Fonts, Radius } from '@/constants/theme';

export type TextInputRef = ComponentRef<typeof TextInput>;

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  name: string;
  label: string;
  aside?: ReactNode;
  error?: string | null;
  /** Shown inside the box on the right, such as a "Confirmed" badge. */
  trailing?: ReactNode;
  ref?: Ref<TextInputRef>;
};

export function TextField({ name, label, aside, error, trailing, ref, ...input }: TextFieldProps) {
  const own = useRef<TextInputRef>(null);
  const [focused, setFocused] = useState(false);

  // The keyboard's own button can arrive before the last letters do, or as autocorrect finishes a word.
  // Take the text it reports, and only go on once the screen has caught up with it.
  const early = useRef<TextInputSubmitEditingEvent>(null);
  useEffect(() => {
    if (!early.current) return;
    const event = early.current;
    early.current = null;
    input.onSubmitEditing?.(event);
  });

  function submit(event: TextInputSubmitEditingEvent) {
    const { text } = event.nativeEvent;
    if (text === input.value || !input.onChangeText) return input.onSubmitEditing?.(event);
    early.current = event;
    input.onChangeText(text);
  }

  return (
    <Field name={name} label={label} aside={aside} error={error} focus={() => own.current?.focus()}>
      <View
        style={[
          styles.box,
          focused && styles.focused,
          !!error && styles.wrong,
          input.editable === false && styles.locked,
        ]}>
        <TextInput
          placeholderTextColor={Colors.placeholder}
          selectionColor={Colors.leaf}
          maxFontSizeMultiplier={1.6}
          accessibilityLabel={error ? `${label}. ${error}` : label}
          {...input}
          ref={(node) => {
            own.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
          onSubmitEditing={submit}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, input.multiline && styles.tall]}
        />
        {trailing}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: Radius.card,
    backgroundColor: Colors.white,
  },
  focused: { borderColor: Colors.leaf, boxShadow: `0 0 0 3px ${Colors.mint}` },
  wrong: { borderColor: Colors.danger },
  locked: { backgroundColor: Colors.selected, borderColor: Colors.mintEdge },
  input: {
    flex: 1,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 8,
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: Colors.ink,
  },
  /** Room for a few lines, starting at the top. */
  tall: { minHeight: 104, paddingTop: 12, lineHeight: 24, textAlignVertical: 'top' },
});
