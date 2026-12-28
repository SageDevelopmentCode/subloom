import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Problem } from '@/components/ui/notice';
import { Colors, Fonts, Gutter, MaxFormWidth } from '@/constants/theme';
import { BODY_MAX, hasSsn } from '@/lib/chat';
import { haptics } from '@/lib/haptics';

type ComposerProps = {
  draft: string;
  onDraft: (words: string) => void;
  onSend: (words: string) => void;
  onWriting: (writing: boolean) => void;
  bottom: number;
};

/** Where a message is written. It grows to five lines and then scrolls. */
export function Composer({ draft, onDraft, onSend, onWriting, bottom }: ComposerProps) {
  const [focused, setFocused] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = draft.trim().length > 0;
  // The newest words, even when the screen has not caught up with a fast typist.
  const newest = useRef(draft);
  useEffect(() => {
    newest.current = draft;
  }, [draft]);

  function send() {
    const words = newest.current;
    if (!words.trim()) return;
    if (hasSsn(words)) {
      haptics.error();
      setProblem('That looks like a Social Security number. Never send one in a chat.');
      return;
    }
    haptics.press();
    newest.current = '';
    onSend(words);
    onDraft('');
  }

  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      {problem && <Problem>{problem}</Problem>}
      <View style={styles.row}>
        <TextInput
          value={draft}
          onChangeText={(words) => {
            newest.current = words;
            onDraft(words);
            setProblem(null);
          }}
          onFocus={() => {
            setFocused(true);
            onWriting(true);
          }}
          onBlur={() => {
            setFocused(false);
            onWriting(false);
          }}
          multiline
          maxLength={BODY_MAX}
          placeholder="Write a message"
          placeholderTextColor={Colors.placeholder}
          selectionColor={Colors.leaf}
          maxFontSizeMultiplier={1.6}
          accessibilityLabel="Write a message"
          style={[styles.input, focused && styles.focused]}
        />
        <Pressable
          onPress={send}
          disabled={!ready}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [styles.send, !ready && styles.empty, pressed && { transform: [{ scale: 0.92 }] }]}>
          <Icon name="send" size={24} strokeWidth={3} color={ready ? Colors.white : Colors.idleInk} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    maxWidth: MaxFormWidth,
    alignSelf: 'center',
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: Gutter - 4,
    backgroundColor: Colors.cream,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  input: {
    flex: 1,
    minHeight: 50,
    maxHeight: 138,
    paddingTop: 13,
    paddingBottom: 12,
    paddingHorizontal: 17,
    borderWidth: 2,
    borderColor: Colors.field,
    borderRadius: 25,
    backgroundColor: Colors.white,
    fontFamily: Fonts.medium,
    fontSize: 16,
    lineHeight: 21,
    color: Colors.ink,
    textAlignVertical: 'center',
  },
  focused: { borderColor: Colors.leaf },
  send: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: Colors.leaf },
  empty: { backgroundColor: Colors.sand },
});
