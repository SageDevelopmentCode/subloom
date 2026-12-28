import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Colors } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useLargeText } from '@/lib/use-large-text';
import { clockWords, dayWords, whenWords } from '@/lib/when';

type TimeChoiceProps = { times: readonly string[]; now: number; busy: string | null; onPick: (time: string) => void };

/** Up to three times side by side. One tap sets it. */
export function TimeChoice({ times, now, busy, onPick }: TimeChoiceProps) {
  const largeText = useLargeText();
  return (
    <View style={[styles.times, largeText && styles.stacked]}>
      {times.map((time) => {
        const date = new Date(time);
        const saving = busy === time;
        return (
          <Pressable
            key={time}
            onPressIn={haptics.press}
            onPress={() => onPick(time)}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityLabel={whenWords(time, now)}
            accessibilityHint="Sets this time for both of you"
            accessibilityState={{ busy: saving, disabled: !!busy }}
            style={({ pressed }) => [
              styles.time,
              !largeText && styles.side,
              (pressed || saving) && styles.down,
              !!busy && !saving && { opacity: 0.5 },
            ]}>
            {saving ? (
              <ActivityIndicator color={Colors.leaf} />
            ) : (
              <>
                <Text type="smallHeavy" color="muted" maxFontSizeMultiplier={1.4}>
                  {dayWords(date, now)}
                </Text>
                <Text type="strong" maxFontSizeMultiplier={1.4}>
                  {clockWords(date)}
                </Text>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', gap: 9 },
  stacked: { flexDirection: 'column' },
  side: { flex: 1 },
  time: {
    minHeight: 62,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: Colors.leaf,
    borderRadius: 18,
    backgroundColor: Colors.white,
    boxShadow: `0 3px 0 ${Colors.leaf}`,
  },
  down: { transform: [{ translateY: 3 }], boxShadow: 'none', backgroundColor: Colors.selected },
});
