import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Colors, Radius } from '@/constants/theme';
import type { Line } from '@/lib/chat';
import { soft } from '@/lib/soft';
import { clockWords } from '@/lib/when';

type BubbleProps = {
  line: Line;
  /** Said aloud before the words of the other side. */
  from: string;
  /** Written while the chat is open, so it comes in softly. */
  fresh: boolean;
  onRetry: (key: string) => void;
};

/** One message, or the name of a day. */
export const Bubble = memo(function Bubble({ line, from, fresh, onRetry }: BubbleProps) {
  if (line.kind === 'day') {
    return (
      <Text type="note" style={styles.day} accessibilityRole="header">
        {line.label}
      </Text>
    );
  }
  const { mine, body, at, last, state, key } = line;
  const failed = state === 'failed';
  const time = clockWords(new Date(at));
  const said = failed ? 'Not sent' : state === 'sending' ? 'Sending' : state === 'sent' ? 'Sent' : '';
  const spoken = `${mine ? 'You' : from}, ${time}. ${body}${said ? `\n${said}` : ''}`;
  const look = [styles.bubble, mine ? styles.bubbleMine : styles.theirs, last && (mine ? styles.tailMine : styles.tail), failed && styles.failed];
  const words = (
    <Text type="lead" color={mine && !failed ? 'white' : 'ink'}>
      {body}
    </Text>
  );
  return (
    <Animated.View entering={fresh ? soft(FadeIn.duration(180)) : undefined} style={[styles.line, mine && styles.mine, last && styles.last]}>
      {failed ? (
        <Pressable
          onPress={() => onRetry(key)}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Tries to send it again"
          style={({ pressed }) => [look, pressed && { opacity: 0.6 }]}>
          {words}
        </Pressable>
      ) : (
        // Not a button, or it would be read out as one that is turned off.
        <View accessible accessibilityLabel={spoken} style={look}>
          {words}
        </View>
      )}
      {(last || failed) && (
        <View style={styles.under} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {failed ? (
            <>
              <Icon name="alert" size={15} color={Colors.danger} />
              <Text type="smallHeavy" color="danger" onPress={() => onRetry(key)}>
                Not sent. Tap to try again
              </Text>
            </>
          ) : (
            <>
              {state === 'sending' && <ActivityIndicator size="small" color={Colors.muted} style={styles.spinner} />}
              <Text type="small">{state === 'sending' ? 'Sending' : state === 'sent' ? `Sent ${time}` : time}</Text>
              {state === 'sent' && <Icon name="check" size={13} strokeWidth={3.2} color={Colors.leaf} />}
            </>
          )}
        </View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  day: { textAlign: 'center', paddingTop: 14, paddingBottom: 10 },
  line: { alignItems: 'flex-start', gap: 4, paddingBottom: 4 },
  mine: { alignItems: 'flex-end' },
  last: { paddingBottom: 12 },
  bubble: { maxWidth: '84%', paddingVertical: 10, paddingHorizontal: 15, borderRadius: Radius.tile },
  bubbleMine: { backgroundColor: Colors.leaf },
  theirs: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.line },
  // One square corner points at whoever said it.
  tailMine: { borderBottomRightRadius: 5 },
  tail: { borderBottomLeftRadius: 5 },
  failed: { borderWidth: 1.5, borderColor: Colors.danger, backgroundColor: Colors.dangerSoft },
  under: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  spinner: { transform: [{ scale: 0.7 }], marginVertical: -4 },
});
